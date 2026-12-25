import { isEditKey, type EditKey } from '../shared/edit-key.ts'
import { isRecord } from '../shared/result.ts'

export type OwnedPage = { handle: string; name: string; key: EditKey }

const PAGES = 'pay:pages'
const DRAFT = 'pay:draft'

function read(name: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null')
  } catch {
    return null
  }
}

// Private windows and some in-app browsers refuse storage. The page still works, it just forgets.
function write(name: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(name)
    else localStorage.setItem(name, JSON.stringify(value))
  } catch {
    return
  }
}

export function ownedPages(): OwnedPage[] {
  const stored = read(PAGES)
  if (!Array.isArray(stored)) return []
  return stored.flatMap((item: unknown) => {
    if (!isRecord(item) || typeof item.handle !== 'string' || !isEditKey(item.key)) return []
    return [{ handle: item.handle, name: typeof item.name === 'string' ? item.name : item.handle, key: item.key }]
  })
}

export const rememberPage = (page: OwnedPage): void =>
  write(PAGES, [page, ...ownedPages().filter((known) => known.handle !== page.handle)])

export const forgetPage = (handle: string): void => write(PAGES, ownedPages().filter((known) => known.handle !== handle))

export const readDraft = (): unknown => read(DRAFT)
export const saveDraft = (draft: object | null): void => write(DRAFT, draft)
