import type { FC } from 'hono/jsx'
import type { Dict } from '../shared/i18n/en.ts'
import { methodBadge, methodLabel, methodSummary, parsePage, type Page, type PageIssue, type PaymentMethod } from '../shared/page.ts'
import { isAccountProviderId, isLinkId } from '../shared/providers.ts'
import { shareText } from '../shared/share.ts'
import { Badge } from '../ui/badge.tsx'
import type { Boot } from '../ui/boot.ts'
import { Icon } from '../ui/icons.tsx'
import { Message } from '../ui/message.tsx'
import type { Choice } from '../ui/options.tsx'
import { bindImageDialog, refreshImage, showChooser, type Selection } from './chooser.tsx'
import { $, bindPage, find, readBoot, render, toast } from './dom.ts'
import { errorText } from './messages.ts'
import { openPicker } from './provider-picker.tsx'
import { forgetAccounts, savedPage, savePage } from './store.ts'
import { bindStory } from './story.ts'
import { bindThemes } from './theme.ts'

type Draft = { name: string; methods: PaymentMethod[] }

const { t, locale } = readBoot<Boot>()
/** The saved accounts. Kept here too, so the app still works for one visit when the browser refuses to store them. */
let saved: Page | undefined = savedPage()
/** The copy the edit screen works on until it is saved. */
let draft: Draft = { name: '', methods: [] }
const selection: Selection = { picked: new Set(), amount: 0, note: '' }
const story = bindStory(t)

const MethodRow: FC<{ t: Dict; method: PaymentMethod; index: number; total: number }> = ({ t, method, index, total }) => {
  const label = methodLabel(method)
  const { number, holder } = methodSummary(method)
  return (
    <li class="method-row" data-id={method.id}>
      <button type="button" class="method-main" data-action="edit" aria-label={`${t.edit} ${label}`}>
        <Badge {...methodBadge(method)} />
        <span class="choice-text"><b><bdi>{label}</bdi></b><span class="choice-number" dir="ltr">{number || holder}</span></span>
      </button>
      <span class="method-tools">
        <button type="button" class="icon-button" data-action="up" aria-label={`${t.moveUp}: ${label}`} disabled={index === 0}><Icon name="up" /></button>
        <button type="button" class="icon-button" data-action="down" aria-label={`${t.moveDown}: ${label}`} disabled={index === total - 1}><Icon name="down" /></button>
        <button type="button" class="icon-button" data-action="remove" aria-label={`${t.remove}: ${label}`}><Icon name="trash" /></button>
      </span>
    </li>
  )
}

function renderDraft(): void {
  const { name, methods } = draft
  render($('#methods', HTMLElement), <>{methods.map((method, index) => <MethodRow t={t} method={method} index={index} total={methods.length} />)}</>)
  $('#methods-empty', HTMLElement).hidden = methods.length > 0
  const [first, ...rest] = methods
  $('#preview-section', HTMLElement).hidden = !first
  if (first) render($('#preview', HTMLElement), <Message text={shareText(t, { name: name.trim(), methods: [first, ...rest] }, {})} />)
}

function setError(field: 'name' | 'methods', text: string): void {
  $(`#${field}-error`, HTMLElement).textContent = text
  $(field === 'methods' ? '#add-method' : '#name', HTMLElement).setAttribute('aria-invalid', String(!!text))
}

function clearErrors(): void {
  setError('name', '')
  setError('methods', '')
  $('#form-error', HTMLElement).textContent = ''
}

function showIssues(issues: readonly PageIssue[]): void {
  for (const { field, code } of issues) {
    if (field === 'name' || field === 'methods') setError(field, errorText(t, code))
    else setError('methods', t.methodInvalid)
  }
  $('#form-error', HTMLElement).textContent = t.fixErrors
  find('#builder [aria-invalid=true]')?.focus()
}

function submit(): void {
  clearErrors()
  const page = parsePage(draft)
  if (!page.ok) return showIssues(page.error)
  keep(page.value)
  location.hash = ''
}

function keep(page: Page): void {
  saved = page
  toast(savePage(page) ? t.saved : t.notSaved)
}

const lastHolder = ({ name, methods }: Draft): string => methods.findLast((method) => method.kind === 'account')?.holder ?? name

/** Saves each account at once. The first one also gives the page its name, so nobody types it twice. */
function addAccount(choice?: Choice): void {
  openPicker({
    t,
    ...(choice && { choice }),
    existing: saved?.methods ?? [],
    holder: saved ? lastHolder(saved) : '',
    askName: !saved,
    onSave: (method, name) => {
      const page = parsePage({ name: saved?.name ?? name, methods: [...(saved?.methods ?? []), method] })
      if (!page.ok) return toast(t.methodInvalid)
      const first = !saved
      keep(page.value)
      selection.picked.add(method.id)
      showScreen()
      if (first) scrollTo({ top: 0, behavior: 'instant' })
      find(`#chooser input[value="${method.id}"]`)?.focus({ preventScroll: first })
    },
  })
}

function bindStart(): void {
  $('#start-screen', HTMLElement).addEventListener('click', ({ target }) => {
    if (!(target instanceof Element)) return
    const choice = target.closest<HTMLElement>('[data-provider]')?.dataset.provider
    if (choice === 'qris' || isAccountProviderId(choice) || isLinkId(choice)) addAccount(choice)
    else if (target.closest('#start-more')) addAccount()
  })
}

function bindForm(): void {
  const name = $('#name', HTMLInputElement)
  name.addEventListener('input', () => {
    draft.name = name.value
    setError('name', '')
    renderDraft()
  })
  $('#builder', HTMLFormElement).addEventListener('submit', (event) => {
    event.preventDefault()
    submit()
  })
  $('#cancel-edit', HTMLElement).addEventListener('click', () => { location.hash = '' })
  $('#delete-yes', HTMLElement).addEventListener('click', () => {
    forgetAccounts()
    location.replace('/')
  })

  const update = (): void => {
    setError('methods', '')
    renderDraft()
  }
  $('#add-method', HTMLElement).addEventListener('click', () => {
    openPicker({ t, existing: draft.methods, holder: lastHolder(draft), onSave: (method) => { draft.methods.push(method); update() } })
  })
  $('#methods', HTMLElement).addEventListener('click', ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>('[data-action]') : null
    const id = button?.closest<HTMLElement>('[data-id]')?.dataset.id
    const index = draft.methods.findIndex((method) => method.id === id)
    const method = draft.methods[index]
    if (!button || !method) return
    const { action } = button.dataset
    if (action === 'edit') {
      openPicker({ t, existing: draft.methods, method, holder: lastHolder(draft), onSave: (changedMethod) => { draft.methods[index] = changedMethod; update() } })
      return
    }
    draft.methods.splice(index, 1)
    if (action === 'up') draft.methods.splice(index - 1, 0, method)
    if (action === 'down') draft.methods.splice(index + 1, 0, method)
    update()
    const row = action === 'remove' ? null : find(`[data-id="${id}"]`)
    const next = row && (find(`[data-action=${action}]:not(:disabled)`, row) ?? find('[data-action=edit]', row))
    ;(next ?? $('#add-method', HTMLElement)).focus()
  })
}

/** The hash holds the screen, so the back button of a phone returns to the one before. */
function showScreen(): void {
  const screen = saved ? (location.hash === '#edit' ? 'form' : 'chooser') : location.hash === '#start' ? 'start' : 'story'
  for (const name of ['story', 'start', 'form', 'chooser']) $(`#${name}-screen`, HTMLElement).hidden = name !== screen
  document.body.classList.toggle('choosing', screen === 'chooser')
  document.documentElement.classList.remove('returning')
  if (screen === 'story') story.start()
  else story.stop()

  const chooser = $('#chooser-screen', HTMLElement)
  if (saved && screen === 'chooser') return showChooser(chooser, { t, locale, page: saved, selection, onAdd: () => addAccount() })
  chooser.replaceChildren()
  if (!saved) return

  draft = { name: saved.name, methods: [...saved.methods] }
  clearErrors()
  $('#name', HTMLInputElement).value = draft.name
  renderDraft()
}

bindPage()
bindThemes(() => void refreshImage())
bindImageDialog(t)
bindStart()
bindForm()
showScreen()
addEventListener('hashchange', () => {
  showScreen()
  scrollTo({ top: 0 })
})
