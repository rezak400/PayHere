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
  else document.documentElement.classList.add('copy-blocked')
  toast(copied ? messages.copied : messages.copyFailed)
}

/** Phones draw the keyboard over the page, so sheets need to know how much of the screen is left. */
function trackKeyboard(): void {
  const view = window.visualViewport
  if (!view) return
  const update = () => {
    const covered = view.scale > 1.01 ? 0 : innerHeight - view.height - view.offsetTop
    const open = covered > 100
    document.documentElement.style.setProperty('--keyboard', open ? `${Math.round(covered)}px` : '0px')
    document.documentElement.style.setProperty('--visible', open ? `${Math.round(view.height)}px` : '100dvh')
  }
  view.addEventListener('resize', update)
  view.addEventListener('scroll', update)
}

/** Copy buttons, dialog buttons and the language menu work the same on every page. */
export function bindPage(messages: { copied: string; copyFailed: string }): void {
  document.documentElement.classList.add('js')
  trackKeyboard()
  document.addEventListener('click', (event) => {
    if (!(event.target instanceof Element)) return
    const { target } = event
    const copyable = target.closest<HTMLElement>('[data-copy]')
    if (copyable) void copy(copyable, copyable.dataset.copy ?? '', messages)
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
