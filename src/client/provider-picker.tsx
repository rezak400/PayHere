import type { FC } from 'hono/jsx'
import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import { MAX_NAME, newMethodId, parseMethod, type MethodField, type MethodId, type PaymentMethod } from '../shared/page.ts'
import { accountProvider, isAccountProviderId, isEwalletId, isLinkId, LINKS } from '../shared/providers.ts'
import { parseQris } from '../shared/qris.ts'
import { cleanText } from '../shared/text.ts'
import { Icon } from '../ui/icons.tsx'
import { DialogHead } from '../ui/dialog.tsx'
import { optionGroups, OptionGrid, type Choice } from '../ui/options.tsx'
import { QrSvg } from '../ui/qr.tsx'
import { $, find, render } from './dom.ts'
import { errorText } from './messages.ts'

const OptionList: FC<{ t: Dict; query: string }> = ({ t, query }) => {
  const { popular, banks, wallets, links, other } = optionGroups(t)
  const wanted = query.trim().toLowerCase()
  if (!wanted) {
    const groups = [[t.popular, popular], [t.banks, [...banks, other]], [t.ewallets, wallets], [t.links, links]] as const
    return <>{groups.map(([title, options]) => <><h3 class="option-title">{title}</h3><OptionGrid options={options} /></>)}</>
  }
  const all = [...new Map([...popular, ...banks, other, ...wallets, ...links].map((option) => [option.id, option])).values()]
  const matches = all.filter(({ label, id, detail }) => `${label} ${id} ${detail}`.toLowerCase().includes(wanted))
  return matches.length ? <OptionGrid options={matches} /> : <><p class="hint">{t.pickNone}</p><OptionGrid options={[other]} /></>
}

const Input: FC<{ field: MethodField; label: string; value: string; attributes?: Record<string, string | number> }> = ({ field, label, value, attributes }) => (
  <div class="field">
    <label for={`method-${field}`}>{label}</label>
    <input id={`method-${field}`} value={value} autocomplete="off" aria-describedby={`method-${field}-error`} {...attributes} />
    <p class="error" id={`method-${field}-error`} />
  </div>
)

const labelOf = (t: Dict, choice: Choice): string =>
  choice === 'qris' ? 'QRIS' : choice === 'other' ? t.otherBank : isLinkId(choice) ? LINKS[choice].label : accountProvider(choice).label

const MethodForm: FC<{ t: Dict; choice: Choice; method: PaymentMethod | undefined; holder: string; askName: boolean }> = ({ t, choice, method, holder, askName }) => {
  const account = method?.kind === 'account' ? method : undefined
  return (
    <form id="method-form" class="fields" novalidate>
      {choice === 'other' && <Input field="customName" label={t.bankName} value={account?.customName ?? ''} attributes={{ maxlength: 30 }} />}
      {isAccountProviderId(choice) && (
        <>
          <Input
            field="number" label={isEwalletId(choice) ? t.phoneNumber : t.accountNumber} value={account?.number ?? ''}
            attributes={{ inputmode: 'numeric', dir: 'ltr', class: 'big', placeholder: isEwalletId(choice) ? '08...' : '' }}
          />
          <Input field="holder" label={t.holder} value={account?.holder ?? holder} attributes={{ maxlength: MAX_NAME, autocomplete: 'name', autocapitalize: 'words' }} />
        </>
      )}
      {isLinkId(choice) && (
        <Input
          field="url" label={fill(t.linkField, { provider: LINKS[choice].label })} value={method?.kind === 'link' ? method.url : ''}
          attributes={{ inputmode: 'url', dir: 'ltr', placeholder: LINKS[choice].example, autocapitalize: 'none', spellcheck: 'false' }}
        />
      )}
      {isLinkId(choice) && askName && <Input field="holder" label={t.nameLabel} value="" attributes={{ maxlength: MAX_NAME, autocomplete: 'name' }} />}
      {choice === 'qris' && (
        <div class="field">
          <label class="drop" for="method-payload">
            <Icon name="qr" /><b>{t.qrisPick}</b><span class="hint">{t.qrisPrivate}</span>
          </label>
          <input type="file" accept="image/*" id="method-payload" class="visually-hidden" aria-describedby="method-payload-error" />
          <p class="error" id="method-payload-error" role="alert" />
          <div id="qris-found" />
        </div>
      )}
      <button class="button wide large" id="method-save">{t.save}</button>
      <p class="hint promise"><Icon name="lock" /><span>{t.onlyHere} {t.noPin}</span></p>
    </form>
  )
}

const choiceOf = (method: PaymentMethod): Choice => (method.kind === 'qris' ? 'qris' : method.provider)

export type PickerOptions = {
  t: Dict
  existing: readonly PaymentMethod[]
  /** The method to change. Leave it out to add one. */
  method?: PaymentMethod
  /** Skips the list and opens the form for this provider. */
  choice?: Choice
  /** Prefills the account name with the last one used. */
  holder: string
  /** True for the very first account, which also names the person. Payment links carry no name, so their form asks. */
  askName?: boolean
  onSave: (method: PaymentMethod, name: string) => void
}

export function openPicker({ t, existing, method, choice: start, holder, askName = false, onSave }: PickerOptions): void {
  const dialog = $('#picker', HTMLDialogElement)
  let payload = method?.kind === 'qris' ? method.payload : ''

  const showList = (): void => {
    render(dialog, (
      <>
        <DialogHead t={t} id="picker-title" title={t.pickTitle} />
        <input type="search" id="provider-search" class="search" placeholder={t.pickSearch} aria-label={t.pickTitle} autocomplete="off" />
        <div id="provider-list"><OptionList t={t} query="" /></div>
      </>
    ))
    const search = $('#provider-search', HTMLInputElement)
    const list = $('#provider-list', HTMLElement)
    search.addEventListener('input', () => render(list, <OptionList t={t} query={search.value} />))
    search.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      find('.option', list)?.click()
    })
    list.addEventListener('click', ({ target }) => {
      const option = target instanceof Element ? target.closest<HTMLElement>('.option') : null
      const choice = option?.dataset.provider
      if (choice === 'qris' || isAccountProviderId(choice) || isLinkId(choice)) showForm(choice)
    })
  }

  const setError = (field: MethodField, text: string): void => {
    const error = find(`#method-${field}-error`)
    if (error) error.textContent = text
    find(`#method-${field}`)?.setAttribute('aria-invalid', String(!!text))
  }

  const nameOf = (saved: PaymentMethod, typed: string): string => {
    if (saved.kind === 'account') return saved.holder
    const qris = saved.kind === 'qris' ? parseQris(saved.payload) : undefined
    return qris?.ok ? qris.value.merchant : cleanText(typed, MAX_NAME)
  }

  const showQris = (): void => {
    const qris = parseQris(payload)
    if (!qris.ok) return
    render($('#qris-found', HTMLElement), (
      <><p class="found"><Icon name="check" />{fill(t.qrisFound, { merchant: qris.value.merchant })}</p><QrSvg text={payload} label={`QRIS ${qris.value.merchant}`} /></>
    ))
  }

  const readFile = async (file: File): Promise<void> => {
    setError('payload', '')
    render($('#qris-found', HTMLElement), <p class="hint">{t.qrisReading}</p>)
    const { readQris } = await import('./qris-reader.ts')
    const qris = await readQris(file)
    render($('#qris-found', HTMLElement), '')
    if (!qris.ok) return setError('payload', t[qris.error])
    payload = qris.value.payload
    showQris()
    $('#method-save', HTMLElement).focus()
  }

  const showForm = (choice: Choice): void => {
    render(dialog, (
      <>
        <DialogHead t={t} id="picker-title" title={labelOf(t, choice)} />
        <MethodForm t={t} choice={choice} method={method} holder={holder} askName={askName} />
        {!method && <button type="button" class="text-button" id="picker-back">{t.back}</button>}
      </>
    ))
    find('#picker-back')?.addEventListener('click', showList)
    if (choice === 'qris') {
      if (payload) showQris()
      const input = $('#method-payload', HTMLInputElement)
      input.addEventListener('change', () => {
        const file = input.files?.[0]
        if (file) void readFile(file)
      })
    }
    const form = $('#method-form', HTMLFormElement)
    form.querySelector<HTMLInputElement>('input:not([type=file])')?.focus()
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      const value = (field: MethodField): string => form.querySelector<HTMLInputElement>(`#method-${field}`)?.value ?? ''
      const id: MethodId = method?.id ?? newMethodId(existing)
      const parsed = parseMethod(
        choice === 'qris' ? { id, kind: 'qris', payload }
        : isLinkId(choice) ? { id, kind: 'link', provider: choice, url: value('url') }
        : { id, kind: 'account', provider: choice, number: value('number'), holder: value('holder'), customName: value('customName') },
      )
      for (const field of ['customName', 'number', 'holder', 'url', 'payload'] as const) setError(field, '')
      const name = parsed.ok ? nameOf(parsed.value, value('holder')) : ''
      const nameMissing = askName && isLinkId(choice) && !value('holder').trim()
      if (parsed.ok && !nameMissing) {
        dialog.close()
        onSave(parsed.value, name)
        return
      }
      if (nameMissing) setError('holder', t.nameRequired)
      for (const { field, code } of parsed.ok ? [] : parsed.error) {
        setError(field, choice === 'qris' && !payload ? t.qrisPick : errorText(t, code, choice))
      }
      find('[aria-invalid=true]', form)?.focus()
    })
  }

  const direct = method ? choiceOf(method) : start
  if (direct) showForm(direct)
  else showList()
  if (!dialog.open) dialog.showModal()
  if (direct) find('input:not([type=file])', dialog)?.focus()
  // On a phone this would raise the keyboard over the list.
  else if (matchMedia('(hover: hover) and (pointer: fine)').matches) find('#provider-search', dialog)?.focus()
}
