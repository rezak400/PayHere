import type { FC } from 'hono/jsx'
import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import type { Locale } from '../shared/locales.ts'
import { isMethodId, MAX_METHODS, methodBadge, methodLabel, methodSummary, type MethodId, type Page, type PaymentMethod } from '../shared/page.ts'
import { MAX_NOTE, shareText, whatsappUrl, type PayRequest } from '../shared/share.ts'
import { cleanText, groupThousands } from '../shared/text.ts'
import { Badge } from '../ui/badge.tsx'
import { Icon } from '../ui/icons.tsx'
import { Message } from '../ui/message.tsx'
import { $, copy, find, render } from './dom.ts'

/** What is ticked and typed. It outlives a redraw, so adding an account keeps it. */
export type Selection = { picked: Set<MethodId>; amount: number; note: string }

const Choice: FC<{ method: PaymentMethod; checked: boolean }> = ({ method, checked }) => {
  const { number, holder } = methodSummary(method)
  return (
    <li>
      <label class="choice">
        <input type="checkbox" name="m" value={method.id} checked={checked} />
        <Badge {...methodBadge(method)} />
        <span class="choice-text">
          <b><bdi>{methodLabel(method)}</bdi></b>
          {number && <span class="choice-number" dir="ltr">{number}</span>}
          {holder && <span class="choice-holder"><bdi>{holder}</bdi></span>}
        </span>
      </label>
    </li>
  )
}

/** Tap accounts, then send. Everything else on the screen stays quieter than that. */
const Chooser: FC<{ t: Dict; page: Page; selection: Selection }> = ({ t, page, selection: { picked, amount, note } }) => (
  <>
    <form class="slip form chooser" id="chooser" novalidate>
      <header class="slip-head">
        <h1 class={page.name.length > 18 ? 'slip-name long' : 'slip-name'}><bdi>{page.name}</bdi></h1>
        <a class="icon-button" href="#edit" aria-label={t.editAccounts}><Icon name="edit" /></a>
      </header>
      <div class="chooser-bar">
        <p id="picked-count" role="status">{t.pickHint}</p>
        {page.methods.length > 1 && <button type="button" class="text-button" id="pick-all">{t.selectAll}</button>}
      </div>
      <ul class="choices">{page.methods.map((method) => <Choice method={method} checked={picked.has(method.id)} />)}</ul>
      {page.methods.length < MAX_METHODS && (
        <button type="button" class="add-row" id="add-account">
          <span class="add-mark"><Icon name="plus" /></span>
          <span class="choice-text"><b>{t.addAnother}</b>{page.methods.length === 1 && <span class="hint">{t.addMoreHint}</span>}</span>
        </button>
      )}
      <div class="fields request-fields">
        <div class="field">
          <label for="amount">{t.amount} <span class="optional">({t.optional})</span></label>
          <div class="prefixed" dir="ltr">
            <span aria-hidden="true">Rp</span>
            <input id="amount" inputmode="numeric" autocomplete="off" placeholder="50.000" value={amount ? groupThousands(String(amount)) : ''} />
          </div>
        </div>
        <div class="field">
          <label for="note">{t.requestFor} <span class="optional">({t.optional})</span></label>
          <input id="note" maxlength={MAX_NOTE} autocomplete="off" value={note} />
          <div class="chips">
            {[t.occasionMeal, t.occasionTrip, t.occasionGift, t.occasionRent].map((text) => <button type="button" class="chip" data-occasion={text}>{text}</button>)}
          </div>
        </div>
      </div>
    </form>
    <section class="preview" id="message-section" aria-labelledby="message-title" hidden>
      <h2 class="preview-title" id="message-title">{t.preview}</h2>
      <div class="chat" id="message" />
    </section>
    <div class="share-bar">
      <a class="button large" id="whatsapp" target="_blank" rel="noopener noreferrer">{fill(t.shareWhatsapp, { count: '0' })}</a>
      <button type="button" class="button quiet large" id="copy-text" aria-label={t.copy}>
        <span class="copy-idle"><Icon name="copy" /></span>
        <span class="copy-done" hidden><Icon name="check" /></span>
      </button>
      <button type="button" class="button quiet large" id="make-image" aria-label={t.shareImage}><Icon name="image" /></button>
    </div>
  </>
)

let objectUrl = ''
/** The open image, and the message that can go with it. */
let current: { image: File; text: string } | undefined
/** Draws the open image again, after the theme changed. */
let redraw: (() => Promise<void>) | undefined
let drawing = 0

export async function refreshImage(): Promise<void> {
  if ($('#image', HTMLDialogElement).open) await redraw?.()
}

export function bindImageDialog(t: Dict): void {
  /** Also copies the message, because some apps drop the text beside an image, and a download has no text. */
  const takeText = (button: HTMLElement): string | undefined => {
    if (!current || !$('#image-text', HTMLInputElement).checked) return undefined
    void copy(button, current.text, t)
    return current.text
  }
  const share = $('#image-share', HTMLElement)
  share.addEventListener('click', () => {
    if (!current) return
    const text = takeText(share)
    // No title: some versions of WhatsApp then send only the title.
    navigator.share({ files: [current.image], ...(text && { text }) }).catch(() => undefined)
  })
  // A picture that is still being drawn must not open the sheet again.
  $('#image', HTMLDialogElement).addEventListener('close', () => { drawing++ })
  const download = $('#image-download', HTMLElement)
  download.addEventListener('click', () => { takeText(download) })
}

/** Shows the image before it is shared. In-app browsers ignore downloads, and there a long press still saves it. */
function showImage(png: Blob, alt: string, text: string): void {
  URL.revokeObjectURL(objectUrl)
  objectUrl = URL.createObjectURL(png)
  const image = new File([png], 'rekening.png', { type: 'image/png' })
  current = { image, text }
  Object.assign($('#image-preview', HTMLImageElement), { src: objectUrl, alt })
  $('#image-download', HTMLAnchorElement).href = objectUrl
  $('#image-share', HTMLElement).hidden = !navigator.canShare?.({ files: [image] })
  const dialog = $('#image', HTMLDialogElement)
  if (!dialog.open) dialog.showModal()
}

type ChooserOptions = { t: Dict; locale: Locale; page: Page; selection: Selection; onAdd: () => void }

export function showChooser(root: Element, { t, locale, page, selection: ask, onAdd }: ChooserOptions): void {
  const { picked } = ask
  for (const id of picked) if (!page.methods.some((method) => method.id === id)) picked.delete(id)
  if (page.methods.length === 1) picked.add(page.methods[0].id)

  const chosen = (): Page | undefined => {
    const [first, ...rest] = page.methods.filter((method) => picked.has(method.id))
    return first && { name: page.name, methods: [first, ...rest] }
  }
  const request = (): PayRequest => ({ ...(ask.amount > 0 && { amount: ask.amount }), ...(ask.note && { note: ask.note }) })

  render(root, <Chooser t={t} page={page} selection={ask} />)
  const form = $('#chooser', HTMLFormElement)
  const whatsapp = $('#whatsapp', HTMLAnchorElement)
  const amount = $('#amount', HTMLInputElement)
  const note = $('#note', HTMLInputElement)

  const refresh = (): void => {
    const selection = chosen()
    const text = selection ? shareText(t, selection, request()) : ''
    const count = String(picked.size)
    whatsapp.textContent = fill(t.shareWhatsapp, { count })
    whatsapp.setAttribute('aria-disabled', String(!selection))
    if (selection) whatsapp.href = whatsappUrl(text)
    else whatsapp.removeAttribute('href')
    $('#copy-text', HTMLButtonElement).disabled = !selection
    $('#make-image', HTMLButtonElement).disabled = !selection
    $('#picked-count', HTMLElement).textContent = selection ? fill(t.selected, { count }) : t.pickHint
    $('#message-section', HTMLElement).hidden = !selection
    render($('#message', HTMLElement), <Message text={text} />)
    const all = find('#pick-all')
    if (all) all.textContent = picked.size === page.methods.length ? t.clearAll : t.selectAll
  }

  form.addEventListener('submit', (event) => event.preventDefault())
  find('#add-account')?.addEventListener('click', onAdd)
  form.addEventListener('change', ({ target }) => {
    if (!(target instanceof HTMLInputElement) || target.name !== 'm' || !isMethodId(target.value)) return
    if (target.checked) picked.add(target.value)
    else picked.delete(target.value)
    refresh()
  })
  find('#pick-all')?.addEventListener('click', () => {
    const every = picked.size < page.methods.length
    for (const { id } of page.methods) every ? picked.add(id) : picked.delete(id)
    for (const box of form.querySelectorAll<HTMLInputElement>('input[name=m]')) box.checked = every
    refresh()
  })
  amount.addEventListener('input', () => {
    const digits = amount.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12)
    amount.value = groupThousands(digits)
    ask.amount = Number(digits)
    refresh()
  })
  note.addEventListener('input', () => {
    ask.note = cleanText(note.value, MAX_NOTE)
    refresh()
  })
  form.addEventListener('click', ({ target }) => {
    const chip = target instanceof Element ? target.closest<HTMLElement>('[data-occasion]') : null
    if (!chip) return
    note.value = ask.note = chip.dataset.occasion ?? ''
    refresh()
  })
  $('#copy-text', HTMLElement).addEventListener('click', ({ currentTarget }) => {
    const selection = chosen()
    if (selection && currentTarget instanceof HTMLElement) void copy(currentTarget, shareText(t, selection, request()), t)
  })
  $('#make-image', HTMLElement).addEventListener('click', async () => {
    const selection = chosen()
    if (!selection) return
    const { drawSlip } = await import('./draw.ts')
    redraw = async () => {
      const turn = ++drawing
      const png = await drawSlip({ t, locale, page: selection, request: request() })
      // Quick theme changes overlap, and only the last one counts.
      if (turn === drawing) showImage(png, fill(t.shareGreeting, { name: page.name }), shareText(t, selection, request(), { withImage: true }))
    }
    await redraw()
  })
  refresh()
}
