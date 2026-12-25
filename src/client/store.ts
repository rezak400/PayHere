import { parsePage, type Page } from '../shared/page.ts'
import type { ThemeId } from '../shared/themes.ts'

const ACCOUNTS = 'pay:accounts'
const THEME = 'pay:theme'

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

export const forgetAccounts = (): boolean => write(ACCOUNTS, null)

export const saveTheme = (id: ThemeId): boolean => write(THEME, id)
