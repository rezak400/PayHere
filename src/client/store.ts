import { parsePage, type Page } from '../shared/page.ts'
import { isRecord } from '../shared/result.ts'

const ACCOUNTS = 'pay:accounts'
const DRAFT = 'pay:draft'

function read(name: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null')
  } catch {
    return null
  }
}

/** False when the browser refuses storage, as private windows and some in-app browsers do. */
function write(name: string, value: unknown): boolean {
  try {
    if (value === null) localStorage.removeItem(name)
    else localStorage.setItem(name, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function savedPage(): Page | undefined {
  const page = parsePage(read(ACCOUNTS))
  return page.ok ? page.value : undefined
}

export function savePage(page: Page): boolean {
  void navigator.storage?.persist?.().catch(() => false)
  return write(ACCOUNTS, page)
}

export function forgetEverything(): void {
  write(ACCOUNTS, null)
  write(DRAFT, null)
}

export const readDraft = (): Record<string, unknown> => {
  const draft = read(DRAFT)
  return isRecord(draft) ? draft : {}
}
export const saveDraft = (draft: object | null): boolean => write(DRAFT, draft)
