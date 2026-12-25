import type { FC } from 'hono/jsx'
import { isEditKey, keyFromLink, newEditKey, type EditKey } from '../shared/edit-key.ts'
import { parseHandle, slugify } from '../shared/handle.ts'
import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import { isLocale, type Locale } from '../shared/locales.ts'
import { methodBadge, methodLabel, parseMethod, parsePageInput, type PageInput, type PageIssue, type PaymentMethod } from '../shared/page.ts'
import { isRecord } from '../shared/result.ts'
import { SITE_HOST } from '../shared/site.ts'
import { cleanText } from '../shared/text.ts'
import { Badge } from '../ui/badge.tsx'
import type { BuilderBoot } from '../ui/boot.ts'
import { examplePage } from '../ui/example.ts'
import { Icon } from '../ui/icons.tsx'
import { Slip } from '../ui/slip.tsx'
import * as api from './api.ts'
import { methodSummary } from './chooser.tsx'
import { $, bindPage, find, readBoot, render, toast } from './dom.ts'
import { errorText } from './messages.ts'
import { openPicker } from './provider-picker.tsx'
import { forgetPage, ownedPages, readDraft, rememberPage, saveDraft } from './store.ts'

type Draft = { name: string; handle: string; handleTouched: boolean; locale: Locale; methods: PaymentMethod[]; key: EditKey }

const { t, locale, cardText, source } = readBoot<BuilderBoot>()
bindPage(t)

function loadDraft(): Draft {
  if (source.mode === 'edit') {
    const { name, handle, locale: pageLocale, methods } = source.page
    return { name, handle, handleTouched: true, locale: pageLocale, methods, key: newEditKey() }
  }
  const stored = readDraft()
  const raw = isRecord(stored) ? stored : {}
  const handle = source.handle || cleanText(raw.handle, 30)
  return {
    name: cleanText(raw.name, 60),
    handle,
    handleTouched: !!source.handle || raw.handleTouched === true,
    locale: isLocale(raw.locale) ? raw.locale : locale,
    methods: (Array.isArray(raw.methods) ? raw.methods : []).flatMap((item) => {
      const method = parseMethod(item)
      return method.ok ? [method.value] : []
    }),
    key: isEditKey(raw.key) ? raw.key : newEditKey(),
  }
}

const draft = loadDraft()
const persist = (): void => { if (source.mode === 'create') saveDraft(draft) }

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

function renderPreview(): void {
  const empty = !draft.name && !draft.methods.length
  const page = empty ? examplePage : { name: draft.name || t.previewEmpty, handle: draft.handle || '...', methods: draft.methods }
  render($('#preview', HTMLElement), <Slip t={t} page={page} preview />)
  $('#preview-title', HTMLElement).textContent = empty ? t.example : t.preview
}

function renderMethods(): void {
  const { methods } = draft
  render($('#methods', HTMLElement), <>{methods.map((method, index) => <MethodRow t={t} method={method} index={index} total={methods.length} />)}</>)
  $('#methods-empty', HTMLElement).hidden = methods.length > 0
}

function changed(): void {
  persist()
  renderPreview()
}

function setError(field: 'name' | 'handle' | 'methods', text: string): void {
  const error = find(`#${field}-error`)
  if (error) error.textContent = text
  find(field === 'methods' ? '#add-method' : `#${field}`)?.setAttribute('aria-invalid', String(!!text))
}

function showIssues(issues: readonly PageIssue[]): void {
  for (const { field, code } of issues) {
    if (field === 'name' || field === 'handle' || field === 'methods') setError(field, errorText(t, code))
    else if (field !== 'locale') setError('methods', t.methodInvalid)
  }
  $('#form-error', HTMLElement).textContent = t.fixErrors
  find('#builder [aria-invalid=true]')?.focus()
}

let handleCheck = new AbortController()
let handleTimer: ReturnType<typeof setTimeout> | undefined

function handleStatus(text: string, state: 'idle' | 'busy' | 'free' = 'idle'): void {
  const status = $('#handle-status', HTMLElement)
  status.textContent = text
  status.dataset.state = state
}

function showTaken(suggestion: unknown): void {
  handleStatus('')
  setError('handle', t.handleTaken)
  if (typeof suggestion !== 'string') return
  const use = Object.assign(document.createElement('button'), { type: 'button', className: 'text-button', textContent: fill(t.handleUse, { handle: suggestion }) })
  use.addEventListener('click', () => {
    setHandle(suggestion)
    draft.handleTouched = true
    $('#handle', HTMLInputElement).focus()
  })
  $('#handle-error', HTMLElement).append(' ', use)
}

function setHandle(text: string): void {
  draft.handle = text
  $('#handle', HTMLInputElement).value = text
  setError('handle', '')
  changed()
  checkHandle()
}

function checkHandle(): void {
  handleCheck.abort()
  clearTimeout(handleTimer)
  if (!draft.handle) return handleStatus(t.handleHint)
  const handle = parseHandle(draft.handle)
  if (!handle.ok) {
    handleStatus('')
    // Someone typing the first letters has not made a mistake yet.
    if (handle.error === 'handleLength' && draft.handle.length < 3) handleStatus(t.handleLength)
    else setError('handle', t[handle.error])
    return
  }
  handleStatus(t.handleChecking, 'busy')
  handleCheck = new AbortController()
  const { signal } = handleCheck
  handleTimer = setTimeout(async () => {
    const result = await api.checkHandle(handle.value, signal).catch(() => undefined)
    if (!result || signal.aborted) return
    if (!result.ok) return handleStatus(t.handleHint)
    if (result.body.status === 'taken') showTaken(result.body.suggestion)
    else handleStatus(t.handleFree, 'free')
  }, 350)
}

async function sendCard(page: PageInput, key: EditKey): Promise<void> {
  try {
    const { drawCard } = await import('./draw.ts')
    await api.uploadCard(page.handle, key, await drawCard({ text: cardText[page.locale], locale: page.locale, title: page.name, handle: page.handle, methods: page.methods }))
  } catch {
    // The page is already live, and the server falls back to a standard card.
    return
  }
}

function failureText({ status, body }: api.ApiFailure): string {
  if (status === 0) return t.networkError
  if (status === 429) return t.rateLimited
  if (status === 401) return t.editWrong
  if (status === 422 && Array.isArray(body.issues)) return t.fixErrors
  return t.serverError
}

async function submit(): Promise<void> {
  for (const field of ['name', 'handle', 'methods'] as const) setError(field, '')
  const formError = $('#form-error', HTMLElement)
  formError.textContent = ''
  const page = parsePageInput(draft)
  if (!page.ok) return showIssues(page.error)

  const button = $('#publish', HTMLButtonElement)
  const label = button.textContent
  button.disabled = true
  button.textContent = source.mode === 'edit' ? t.saving : t.publishing
  const result = await (source.mode === 'edit' ? api.updatePage : api.createPage)(page.value, draft.key)
  if (result.ok) {
    await sendCard(page.value, draft.key)
    if (source.mode === 'create') {
      saveDraft(null)
      location.assign(`/${page.value.handle}#new=${draft.key}`)
      return
    }
    rememberPage({ handle: page.value.handle, name: page.value.name, key: draft.key })
    toast(t.saved)
  } else if (result.status === 409) {
    showTaken(result.body.suggestion)
    formError.textContent = t.handleTaken
    $('#handle', HTMLElement).focus()
  } else {
    formError.textContent = failureText(result)
  }
  button.disabled = false
  button.textContent = label
}

function bindMethods(): void {
  const lastHolder = (): string => draft.methods.findLast((method) => method.kind === 'account')?.holder ?? draft.name
  const update = (): void => {
    renderMethods()
    setError('methods', '')
    changed()
  }
  $('#add-method', HTMLElement).addEventListener('click', () => {
    openPicker({
      t, existing: draft.methods, holder: lastHolder(),
      onSave: (method) => {
        draft.methods.push(method)
        update()
      },
    })
  })
  $('#methods', HTMLElement).addEventListener('click', ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>('[data-action]') : null
    const id = button?.closest<HTMLElement>('[data-id]')?.dataset.id
    const index = draft.methods.findIndex((method) => method.id === id)
    const method = draft.methods[index]
    if (!button || !method) return
    const { action } = button.dataset
    if (action === 'edit') {
      openPicker({ t, existing: draft.methods, method, holder: lastHolder(), onSave: (saved) => { draft.methods[index] = saved; update() } })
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

function bindForm(): void {
  const name = $('#name', HTMLInputElement)
  name.value = draft.name
  name.addEventListener('input', () => {
    draft.name = name.value
    setError('name', '')
    if (draft.handleTouched) changed()
    else setHandle(slugify(name.value))
  })
  if (source.mode === 'create') {
    const handle = $('#handle', HTMLInputElement)
    handle.value = draft.handle
    handle.addEventListener('input', () => {
      draft.handleTouched = handle.value !== ''
      const typed = handle.value.toLowerCase().replace(/[\s_.]+/g, '-')
      if (typed !== handle.value) handle.value = typed
      setHandle(typed)
    })
    if (draft.handle) checkHandle()
  }
  const language = $('#locale', HTMLSelectElement)
  language.value = draft.locale
  language.addEventListener('change', () => {
    if (isLocale(language.value)) draft.locale = language.value
    persist()
  })
  $('#builder', HTMLFormElement).addEventListener('submit', (event) => {
    event.preventDefault()
    void submit()
  })
  bindMethods()
  renderMethods()
  renderPreview()
}

function showOwnedPages(): void {
  const mine = $('#mine', HTMLElement)
  const pages = ownedPages()
  if (!pages.length) return
  mine.hidden = false
  // Someone who already has a page came to share it, not to read the pitch.
  $('.hero', HTMLElement).hidden = true
  render(mine, (
    <>
      <h1>{t.yourPages}</h1>
      <ul>
        {pages.map((page) => (
          <li class="mine-page">
            <a class="mine-main" href={`/${page.handle}#pick`}>
              <span><b><bdi>{page.name}</bdi></b><small dir="ltr">{SITE_HOST}/{page.handle}</small></span>
              <span class="button">{t.chooseToShare}</span>
            </a>
            <a class="text-button" href={`/${page.handle}/edit`} aria-label={`${t.edit} ${page.name}`}>{t.edit}</a>
          </li>
        ))}
      </ul>
    </>
  ))
}

function bindDelete(handle: string): void {
  $('#delete-yes', HTMLElement).addEventListener('click', async () => {
    const result = await api.deletePage(handle, draft.key)
    if (!result.ok) return toast(failureText(result))
    forgetPage(handle)
    location.replace('/')
  })
}

async function unlock(handle: string, name: string): Promise<void> {
  const open = async (key: EditKey | undefined): Promise<'open' | 'wrong' | 'offline'> => {
    if (!key) return 'wrong'
    const result = await api.verifyKey(handle, key)
    if (!result.ok) return result.status === 401 ? 'wrong' : 'offline'
    draft.key = key
    rememberPage({ handle, name, key })
    $('#locked', HTMLElement).hidden = true
    $('#workbench', HTMLElement).hidden = false
    bindForm()
    bindDelete(handle)
    return 'open'
  }
  const fromLink = keyFromLink(location.hash)
  if (location.hash) history.replaceState(null, '', location.pathname)
  const known = fromLink ?? ownedPages().find((page) => page.handle === handle)?.key
  const first = known && (await open(known))
  if (first === 'open') return
  const error = $('#unlock-error', HTMLElement)
  if (first) error.textContent = first === 'wrong' ? t.editWrong : t.networkError
  $('#locked', HTMLElement).hidden = false
  $('#unlock', HTMLFormElement).addEventListener('submit', async (event) => {
    event.preventDefault()
    const outcome = await open(keyFromLink($('#edit-link', HTMLInputElement).value))
    if (outcome !== 'open') error.textContent = outcome === 'wrong' ? t.editWrong : t.networkError
  })
}

if (source.mode === 'edit') {
  void unlock(source.page.handle, source.page.name)
} else {
  showOwnedPages()
  bindForm()
}
