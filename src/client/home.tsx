import type { FC } from 'hono/jsx'
import type { Dict } from '../shared/i18n/en.ts'
import { MAX_NAME, methodBadge, methodLabel, parseMethod, parsePage, type Page, type PageIssue, type PaymentMethod } from '../shared/page.ts'
import { shareText } from '../shared/share.ts'
import { cleanText } from '../shared/text.ts'
import { Badge } from '../ui/badge.tsx'
import type { Boot } from '../ui/boot.ts'
import { examplePage } from '../ui/example.ts'
import { Icon } from '../ui/icons.tsx'
import { Message } from '../ui/message.tsx'
import { bindImageDialog, methodSummary, showChooser } from './chooser.tsx'
import { $, bindPage, find, readBoot, render, toast } from './dom.ts'
import { errorText } from './messages.ts'
import { openPicker } from './provider-picker.tsx'
import { forgetEverything, readDraft, saveDraft, savedPage, savePage } from './store.ts'

type Draft = { name: string; methods: PaymentMethod[] }

const { t, locale } = readBoot<Boot>()
/** The saved accounts. Kept here too, so the app still works for one visit when the browser refuses to store them. */
let saved: Page | undefined = savedPage()
let draft: Draft = { name: '', methods: [] }

function storedDraft(): Draft {
  const { name, methods } = readDraft()
  return {
    name: cleanText(name, MAX_NAME),
    methods: (Array.isArray(methods) ? methods : []).flatMap((item: unknown) => {
      const method = parseMethod(item)
      return method.ok ? [method.value] : []
    }),
  }
}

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
  const page = first ? { name: name.trim() || first.kind === 'account' && first.holder || examplePage.name, methods: [first, ...rest] } satisfies Page : examplePage
  render($('#preview', HTMLElement), <Message text={shareText(t, page, {})} />)
  $('#preview-title', HTMLElement).textContent = first ? t.preview : t.example
}

function changed(): void {
  // Edits to saved accounts wait for the save button. A first draft survives a reload.
  if (!saved) saveDraft(draft)
  renderDraft()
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
  saved = page.value
  const stored = savePage(saved)
  saveDraft(null)
  if (location.hash) location.hash = ''
  else showScreen()
  toast(stored ? t.saved : t.notSaved)
}

function bindForm(): void {
  const name = $('#name', HTMLInputElement)
  name.addEventListener('input', () => {
    draft.name = name.value
    setError('name', '')
    changed()
  })
  $('#builder', HTMLFormElement).addEventListener('submit', (event) => {
    event.preventDefault()
    submit()
  })
  $('#cancel-edit', HTMLElement).addEventListener('click', () => { location.hash = '' })
  $('#delete-yes', HTMLElement).addEventListener('click', () => {
    forgetEverything()
    location.replace('/')
  })

  const lastHolder = (): string => draft.methods.findLast((method) => method.kind === 'account')?.holder ?? draft.name
  const update = (): void => {
    setError('methods', '')
    changed()
  }
  $('#add-method', HTMLElement).addEventListener('click', () => {
    openPicker({ t, existing: draft.methods, holder: lastHolder(), onSave: (method) => { draft.methods.push(method); update() } })
  })
  $('#methods', HTMLElement).addEventListener('click', ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>('[data-action]') : null
    const id = button?.closest<HTMLElement>('[data-id]')?.dataset.id
    const index = draft.methods.findIndex((method) => method.id === id)
    const method = draft.methods[index]
    if (!button || !method) return
    const { action } = button.dataset
    if (action === 'edit') {
      openPicker({ t, existing: draft.methods, method, holder: lastHolder(), onSave: (changedMethod) => { draft.methods[index] = changedMethod; update() } })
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

/** The hash holds the screen, so the back button of a phone leaves the form. */
function showScreen(): void {
  const choosing = saved !== undefined && location.hash !== '#edit'
  const chooser = $('#chooser-screen', HTMLElement)
  $('#form-screen', HTMLElement).hidden = choosing
  chooser.hidden = !choosing
  document.body.classList.toggle('choosing', choosing)
  if (choosing) return showChooser(chooser, { t, locale, page: saved as Page })

  chooser.replaceChildren()
  draft = saved ? { name: saved.name, methods: [...saved.methods] } : storedDraft()
  clearErrors()
  $('#name', HTMLInputElement).value = draft.name
  $('#hero', HTMLElement).hidden = saved !== undefined
  $('#edit-more', HTMLElement).hidden = saved === undefined
  $('#form-title', HTMLElement).textContent = saved ? t.editAccounts : t.buildTitle
  renderDraft()
}

bindPage()
bindImageDialog()
bindForm()
showScreen()
addEventListener('hashchange', () => {
  showScreen()
  scrollTo({ top: 0 })
})
