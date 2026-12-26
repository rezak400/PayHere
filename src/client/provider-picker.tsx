import type { FC } from 'hono/jsx'
import { isDuplicate, numberIn, numberState } from '../shared/entry.ts'
import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import { MAX_NAME, newMethodId, normalizeNumber, parseMethod, type MethodField, type MethodId, type PaymentMethod } from '../shared/page.ts'
import { accountProvider, isAccountProviderId, isEwalletId, isLinkId, LINKS, QRIS_BADGE, type AccountProviderId, type BadgeLook } from '../shared/providers.ts'
import { parseQris } from '../shared/qris.ts'
import { cleanText, groupDigits } from '../shared/text.ts'
import { Icon } from '../ui/icons.tsx'
import { DialogHead } from '../ui/dialog.tsx'
import { optionGroups, OptionGrid, type Choice, type Option } from '../ui/options.tsx'
import { QrSvg } from '../ui/qr.tsx'
import { $, find, render } from './dom.ts'
import { errorText } from './messages.ts'

const OptionList: FC<{ t: Dict; query: string }> = ({ t, query }) => {
  const { popular, banks, wallets, links, other } = optionGroups(t)
  const wanted = query.trim().toLowerCase()
  if (!wanted) {
    // The popular ones stand on top already, so the groups below hold only the rest.
    const rest = (options: readonly Option[]) => options.filter(({ id }) => !popular.some((option) => option.id === id))
    const groups = [[t.popular, popular], [t.banks, [...rest(banks), other]], [t.ewallets, rest(wallets)], [t.links, links]] as const
    return <>{groups.map(([title, options]) => <><h3 class="option-title">{title}</h3><OptionGrid options={options} /></>)}</>
  }
  const all = [...new Map([...popular, ...banks, other, ...wallets, ...links].map((option) => [option.id, option])).values()]
  const matches = all.filter(({ label, id, detail, alias = '' }) => `${label} ${id} ${detail} ${alias}`.toLowerCase().includes(wanted))
  return matches.length ? <OptionGrid options={matches} /> : <><p class="hint">{t.pickNone}</p><OptionGrid options={[other]} /></>
}

const Input: FC<{ field: MethodField; label: string; value: string; attributes?: Record<string, string | number> }> = ({ field, label, value, attributes }) => (
  <div class="field">
    <label for={`method-${field}`}>{label}</label>
    <input id={`method-${field}`} value={value} autocomplete="off" aria-describedby={`method-${field}-error`} {...attributes} />
    <p class="error" id={`method-${field}-error`} />
  </div>
)

/** A big number in groups of four, a button that takes it from a copied text, and a line that counts the digits. */
const NumberInput: FC<{ t: Dict; provider: AccountProviderId; value: string }> = ({ t, provider, value }) => (
  <div class="field">
    <label for="method-number">{isEwalletId(provider) ? t.phoneNumber : t.accountNumber}</label>
    <div class="number-row" dir="ltr">
      <input id="method-number" class="big" value={groupDigits(value).join(' ')} inputmode="numeric" autocomplete="off" enterkeyhint="next" placeholder={isEwalletId(provider) ? '0812...' : ''} aria-describedby="method-number-hint method-number-error" />
      <button type="button" class="chip" id="number-paste" hidden>{t.paste}</button>
    </div>
    <p class="hint number-hint" id="method-number-hint" />
    <p class="error" id="method-number-error" />
  </div>
)

const badgeOf = (choice: Choice): BadgeLook => (choice === 'qris' ? QRIS_BADGE : isLinkId(choice) ? LINKS[choice] : accountProvider(choice))

const labelOf = (t: Dict, choice: Choice): string =>
  choice === 'qris' ? 'QRIS' : choice === 'other' ? t.otherBank : isLinkId(choice) ? LINKS[choice].label : accountProvider(choice).label

const MethodForm: FC<{ t: Dict; choice: Choice; method: PaymentMethod | undefined; holder: string; askName: boolean }> = ({ t, choice, method, holder, askName }) => {
  const account = method?.kind === 'account' ? method : undefined
  return (
    <form id="method-form" class="fields" novalidate>
      {choice === 'other' && <Input field="customName" label={t.bankName} value={account?.customName ?? ''} attributes={{ maxlength: 30 }} />}
      {isAccountProviderId(choice) && (
        <>
          <NumberInput t={t} provider={choice} value={account?.number ?? ''} />
          <Input field="holder" label={t.holder} value={account?.holder ?? holder} attributes={{ maxlength: MAX_NAME, autocomplete: 'name', autocapitalize: 'words', enterkeyhint: 'done' }} />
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
    dialog.classList.add('listing')
    render(dialog, (
      <>
        <DialogHead t={t} id="picker-title" title={t.pickTitle} />
        <div id="provider-list"><OptionList t={t} query="" /></div>
        <label class="search-bar"><Icon name="search" /><input type="search" id="provider-search" class="search" placeholder={t.pickSearch} aria-label={t.pickTitle} autocomplete="off" enterkeyhint="go" /></label>
      </>
    ))
    const search = $('#provider-search', HTMLInputElement)
    const list = $('#provider-list', HTMLElement)
    search.addEventListener('input', () => {
      render(list, <OptionList t={t} query={search.value} />)
      // Results sit right above the search, where the thumb is.
      list.classList.toggle('results', !!search.value.trim())
      list.scrollTop = 0
    })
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

  /** Helps while someone types: groups the digits, counts them, and names a mistake as soon as it is certain. */
  const bindNumber = (provider: AccountProviderId, form: HTMLFormElement): { needsAnswer: () => boolean } => {
    const input = $('#method-number', HTMLInputElement, form)
    const hint = $('#method-number-hint', HTMLElement, form)
    const paste = $('#number-paste', HTMLElement, form)
    const save = $('#method-save', HTMLElement, form)
    const { min, max, usual } = accountProvider(provider).digits
    const label = accountProvider(provider).label
    const wanted = usual ?? (min === max ? max : undefined)
    const usualText = usual ? fill(t.numberUsual, { provider: label, digits: String(usual) }) : ''
    /** The unusual number the person already said is right. A saved one needs no second answer. */
    let sure = method?.kind === 'account' ? method.number : ''
    let asked = { number: '', at: 0 }
    let last = input.value
    const digits = (): string => normalizeNumber(provider, input.value.normalize('NFKC'))

    const refresh = (): void => {
      const state = numberState(provider, digits())
      const count = String(digits().length)
      paste.hidden = !!digits() || !navigator.clipboard?.readText
      hint.classList.toggle('done', state === 'done')
      hint.classList.remove('ask')
      const total = wanted && state !== 'done' ? `${count}/${wanted}` : count
      const idle = isEwalletId(provider) ? t.phoneInvalid : wanted === max ? errorText(t, 'numberLength', provider) : ''
      render(hint, state === 'empty' ? idle : <>{state === 'done' && <Icon name="check" />}{fill(t.digitCount, { count: total })}</>)
      setError('number', state === 'start' ? t.phoneInvalid : state === 'long' ? errorText(t, 'numberLength', provider) : '')
      save.textContent = t.save
    }
    const ask = (): void => {
      hint.textContent = usualText
      hint.classList.add('ask')
    }
    /** Keeps the caret in front of the same digits, whatever the spaces do. */
    const write = (text: string, after = 0): void => {
      input.value = groupDigits(text).join(' ')
      let at = input.value.length
      for (let left = after; left > 0 && at > 0; at--) if (input.value[at - 1] !== ' ') left--
      while (at > 0 && input.value[at - 1] === ' ') at--
      if (document.activeElement === input) input.setSelectionRange(at, at)
      last = input.value
      refresh()
    }
    /** Phone keyboards for numbers have no key for the next field. */
    const moveOn = (): void => {
      const holderInput = $('#method-holder', HTMLInputElement, form)
      if (min === max && numberState(provider, digits()) === 'done' && !holderInput.value) holderInput.focus()
    }

    input.addEventListener('input', (event) => {
      const typing = event instanceof InputEvent && /^insert(Composition)?Text$/.test(event.inputType)
      const added = digits().length - last.replace(/\D/g, '').length
      // One digit too many is a slip. A long pasted number stays whole, so nobody saves half of it.
      if (typing && added === 1 && digits().length > max) {
        input.value = last
        return
      }
      // Android keyboards offer a copied text as a suggestion and insert it at once, without a paste event.
      if (!last && added > 1) {
        write(numberIn(provider, input.value))
        moveOn()
        return
      }
      const after = input.value.slice(input.selectionStart ?? input.value.length).replace(/\D/g, '').length
      write(digits(), after)
      if (typing) moveOn()
    })
    input.addEventListener('paste', (event) => {
      const text = event.clipboardData?.getData('text') ?? ''
      if (digits() || !text) return
      event.preventDefault()
      write(numberIn(provider, text))
      moveOn()
    })
    input.addEventListener('blur', () => {
      const state = numberState(provider, digits())
      if (state === 'short') setError('number', errorText(t, 'numberLength', provider))
      if (state === 'unusual' && sure !== digits()) ask()
    })
    paste.addEventListener('click', async () => {
      const text = await navigator.clipboard.readText().catch(() => '')
      input.focus()
      write(numberIn(provider, text))
      if (digits()) moveOn()
      else setError('number', t.numberRequired)
    })
    refresh()

    return {
      needsAnswer: () => {
        const number = digits()
        if (numberState(provider, number) !== 'unusual' || sure === number) return false
        // A double tap on Save must not count as the answer.
        if (asked.number === number) {
          if (Date.now() - asked.at < 600) return true
          sure = number
          return false
        }
        asked = { number, at: Date.now() }
        ask()
        hint.scrollIntoView({ block: 'center' })
        save.textContent = t.numberSure
        return true
      },
    }
  }

  const showForm = (choice: Choice): void => {
    dialog.classList.remove('listing')
    render(dialog, (
      <>
        <DialogHead t={t} id="picker-title" title={labelOf(t, choice)} badge={badgeOf(choice)} />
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
    const number = isAccountProviderId(choice) ? bindNumber(choice, form) : undefined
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
      if (parsed.ok && isDuplicate(parsed.value, existing)) {
        const field = parsed.value.kind === 'account' ? 'number' : parsed.value.kind === 'link' ? 'url' : 'payload'
        setError(field, t.duplicate)
        find(`#method-${field}`)?.focus()
        return
      }
      if (parsed.ok && parsed.value.kind === 'account' && !/\p{L}/u.test(parsed.value.holder)) {
        setError('holder', t.holderRequired)
        find('#method-holder')?.focus()
        return
      }
      if (parsed.ok && !nameMissing && number?.needsAnswer()) return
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
