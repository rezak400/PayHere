import type { Child } from 'hono/jsx'

/** Finds an element the server is known to have rendered. */
export function $<T extends Element>(selector: string, type: { new (): T }, root: ParentNode = document): T {
  const element = root.querySelector(selector)
  if (!(element instanceof type)) throw new Error(`Missing ${selector}`)
  return element
}

export const find = (selector: string, root: ParentNode = document): HTMLElement | null => root.querySelector<HTMLElement>(selector)

/** JSX components escape their values, so their markup is safe to assign. */
export const render = (target: Element, node: Child): void => {
  target.innerHTML = String(node ?? '')
}

export const readBoot = <T>(): T => JSON.parse($('#boot', HTMLScriptElement).textContent ?? 'null') as T

let toastTimer: ReturnType<typeof setTimeout> | undefined
export function toast(text: string): void {
  const element = $('#announce', HTMLElement)
  // Everything outside an open dialog is hidden from screen readers.
  ;([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body).append(element)
  // Clearing first makes screen readers repeat the same message.
  element.textContent = ''
  requestAnimationFrame(() => { element.textContent = text })
  element.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => element.classList.remove('show'), 2600)
}

const flashes = new WeakMap<Element, ReturnType<typeof setTimeout>>()
export function flashCopied(button: Element): void {
  const swap = (done: boolean) => {
    button.classList.toggle('done', done)
    find('.copy-idle', button)?.toggleAttribute('hidden', done)
    find('.copy-done', button)?.toggleAttribute('hidden', !done)
  }
  clearTimeout(flashes.get(button))
  swap(true)
  flashes.set(button, setTimeout(() => swap(false), 2000))
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // In-app browsers often block the Clipboard API but still allow the old command.
    const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true })
    area.className = 'offscreen'
    const host = document.querySelector('dialog[open]') ?? document.body
    host.append(area)
    area.select()
    area.setSelectionRange(0, text.length)
    const copied = document.execCommand('copy')
    area.remove()
    return copied
  }
}

export async function copy(button: HTMLElement, text: string, messages: { copied: string; copyFailed: string }): Promise<void> {
  const copied = await writeClipboard(text)
  button.focus()
  if (copied) flashCopied(button)
  toast(copied ? messages.copied : messages.copyFailed)
}

/** Most phones draw the keyboard over the page, and some browsers make the page shorter. Sheets need to know both. */
function trackKeyboard(): void {
  const view = window.visualViewport
  if (!view) return
  let width = innerWidth
  let tallest = innerHeight
  const update = () => {
    tallest = innerWidth === width ? Math.max(tallest, innerHeight) : innerHeight
    width = innerWidth
    const covered = view.scale > 1.01 ? 0 : innerHeight - view.height - view.offsetTop
    const open = covered > 100
    document.documentElement.style.setProperty('--keyboard', open ? `${Math.round(covered)}px` : '0px')
    document.documentElement.style.setProperty('--visible', open ? `${Math.round(view.height)}px` : '100dvh')
    // An address bar takes less than 150px, and a keyboard takes more.
    const typing = open || (tallest - innerHeight > 150 && !!document.activeElement?.matches('input, textarea'))
    document.documentElement.classList.toggle('typing', typing)
    return typing
  }
  const resized = () => {
    // The keyboard makes the sheet shorter after the focus, so the field in use can end up behind the button.
    if (!update()) return
    const field = document.querySelector('dialog[open] .field:focus-within')
    // First the field with its label and message, then the input itself, in case not all of that fits.
    for (const part of [field, field && document.activeElement]) part?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  }
  view.addEventListener('resize', resized)
  addEventListener('resize', resized)
  view.addEventListener('scroll', update)
}

/** Dialog buttons and the language menu. */
export function bindPage(): void {
  document.documentElement.classList.add('js')
  trackKeyboard()
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const { target } = event
    const opener = target.closest<HTMLElement>('[data-open]')
    if (opener) $(`#${opener.dataset.open}`, HTMLDialogElement).showModal()
    if (target.closest('[data-close]') || target instanceof HTMLDialogElement) target.closest('dialog')?.close()
    const menu = document.querySelector<HTMLDetailsElement>('.lang[open]')
    if (menu && !menu.contains(target)) menu.open = false
  })
  document.addEventListener('keydown', (event) => {
    const menu = document.querySelector<HTMLDetailsElement>('.lang[open]')
    if (event.key !== 'Escape' || !menu) return
    menu.open = false
    find('summary', menu)?.focus()
  })
}
