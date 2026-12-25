import { editUrl, isEditKey, type EditKey } from '../shared/edit-key.ts'
import { fill } from '../shared/i18n/fill.ts'
import { isMethodId, type MethodId } from '../shared/page.ts'
import { MAX_NOTE, pageUrl, requestedMethods, type PayRequest } from '../shared/request.ts'
import { shareText, whatsappUrl } from '../shared/share.ts'
import { cleanText } from '../shared/text.ts'
import type { PayBoot } from '../ui/boot.ts'
import { ShareSheet } from '../ui/share-dialog.tsx'
import { Chooser, ShareBar } from './chooser.tsx'
import { $, bindPage, copy, find, readBoot, render } from './dom.ts'
import { bindImageDialog, showImage } from './image-dialog.ts'
import { ownedPages, rememberPage } from './store.ts'

const { t, locale, page, request } = readBoot<PayBoot>()
const { origin } = location

bindPage(t)
bindImageDialog()

function claimNewPage(): EditKey | undefined {
  const key = /^#new=(.+)$/.exec(location.hash)?.[1]
  if (!isEditKey(key)) return undefined
  // The key leaves the address bar at once, so copying the address never leaks it.
  history.replaceState(null, '', location.pathname + location.search + '#pick')
  rememberPage({ handle: page.handle, name: page.name, key })
  const banner = $('#owner', HTMLElement)
  banner.hidden = false
  $('#owner-copy', HTMLElement).addEventListener('click', (event) => {
    if (event.currentTarget instanceof HTMLElement) void copy(event.currentTarget, editUrl(origin, page.handle, key), { ...t, copied: t.linkCopied })
  })
  return key
}

const isOwner = claimNewPage() !== undefined || ownedPages().some((owned) => owned.handle === page.handle)

const only = page.methods.length === 1 ? page.methods.map((method) => method.id) : undefined
const picked = new Set<MethodId>(request.methods ?? only ?? (isOwner ? [] : page.methods.map((method) => method.id)))
const ask: { amount: number; note: string } = { amount: request.amount ?? 0, note: request.note ?? '' }

const currentRequest = (): PayRequest => ({
  ...(ask.amount > 0 && { amount: ask.amount }),
  ...(ask.note && { note: ask.note }),
  ...(picked.size > 0 && picked.size < page.methods.length && {
    methods: page.methods.map((method) => method.id).filter((id) => picked.has(id)),
  }),
})

const currentText = (): string => {
  const chosen = currentRequest()
  return shareText(t, page, chosen, pageUrl(origin, page.handle, chosen))
}

function refresh(): void {
  const whatsapp = $('#whatsapp', HTMLAnchorElement)
  const count = String(picked.size)
  whatsapp.textContent = fill(t.shareWhatsapp, { count })
  whatsapp.setAttribute('aria-disabled', String(!picked.size))
  if (picked.size) whatsapp.href = whatsappUrl(currentText())
  else whatsapp.removeAttribute('href')
  $('#copy-text', HTMLButtonElement).disabled = !picked.size
  $('#more', HTMLButtonElement).disabled = !picked.size
  $('#picked-count', HTMLElement).textContent = picked.size ? fill(t.selected, { count }) : t.pickHint
  const all = find('#pick-all')
  if (all) all.textContent = picked.size === page.methods.length ? t.clearAll : t.selectAll
}

function openShareSheet(): void {
  const chosen = currentRequest()
  const url = pageUrl(origin, page.handle, chosen)
  const sheet = $('#share', HTMLDialogElement)
  render(sheet, <ShareSheet t={t} page={page} request={chosen} origin={origin} canShare={'share' in navigator} />)
  find('#native-share', sheet)?.addEventListener('click', () => {
    navigator.share({ text: fill(t.shareGreeting, { name: page.name }), url }).catch(() => undefined)
  })
  const draw = () => import('./draw.ts')
  find('[data-image=story]', sheet)?.addEventListener('click', async () => {
    const { drawStory } = await draw()
    const png = await drawStory({ t, locale, name: page.name, handle: page.handle, url, methods: requestedMethods(page.methods, chosen), request: chosen })
    showImage(png, t.storyImage, `${page.handle}-story.png`)
  })
  find('[data-image=qr]', sheet)?.addEventListener('click', async () => {
    const { drawQr } = await draw()
    showImage(await drawQr({ text: url, title: page.name, caption: url.replace(/^https?:\/\//, '').split('?')[0] ?? '' }), t.pageQr, `${page.handle}-qr.png`)
  })
  sheet.showModal()
}

const formatTyped = (digits: string): string => digits.replace(/\B(?=(\d{3})+$)/g, '.')

function buildChooser(): void {
  const root = $('#picker', HTMLElement)
  render(root, <><Chooser t={t} page={page} request={request} picked={picked} /><ShareBar t={t} /></>)
  const form = $('#chooser', HTMLFormElement)
  const amount = $('#amount', HTMLInputElement)
  const note = $('#note', HTMLInputElement)
  amount.value = ask.amount ? formatTyped(String(ask.amount)) : ''

  form.addEventListener('submit', (event) => event.preventDefault())
  form.addEventListener('change', ({ target }) => {
    if (!(target instanceof HTMLInputElement) || target.name !== 'm' || !isMethodId(target.value)) return
    if (target.checked) picked.add(target.value)
    else picked.delete(target.value)
    refresh()
  })
  find('#pick-all')?.addEventListener('click', () => {
    const every = picked.size < page.methods.length
    for (const box of form.querySelectorAll<HTMLInputElement>('input[name=m]')) {
      box.checked = every
      if (isMethodId(box.value)) every ? picked.add(box.value) : picked.delete(box.value)
    }
    refresh()
  })
  amount.addEventListener('input', () => {
    const digits = amount.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 12)
    amount.value = formatTyped(digits)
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
  $('#copy-text', HTMLElement).addEventListener('click', (event) => {
    if (event.currentTarget instanceof HTMLElement) void copy(event.currentTarget, currentText(), t)
  })
  $('#more', HTMLElement).addEventListener('click', openShareSheet)
  refresh()
}

// The hash holds the view, so the phone's back button leaves the chooser.
function showView(): void {
  const choosing = location.hash === '#pick' || (isOwner && location.hash !== '#view')
  const picker = $('#picker', HTMLElement)
  if (choosing && !picker.childElementCount) buildChooser()
  $('#payer', HTMLElement).hidden = choosing
  picker.hidden = !choosing
  document.body.classList.toggle('choosing', choosing)
  $('#owner-links', HTMLElement).hidden = !(isOwner && choosing)
}
showView()
addEventListener('hashchange', () => {
  showView()
  scrollTo({ top: 0 })
})

document.addEventListener('click', async ({ target }) => {
  const button = target instanceof Element ? target.closest<HTMLElement>('[data-save-qris]') : null
  if (!button) return
  const { drawQr } = await import('./draw.ts')
  const merchant = button.dataset.merchant ?? ''
  showImage(await drawQr({ text: button.dataset.saveQris ?? '', title: merchant, caption: 'QRIS' }), `QRIS ${merchant}`, `qris-${page.handle}.png`)
})
