import { bankIds, ewalletIds, linkIds } from './providers.ts'
import { err, ok, type Result } from './result.ts'

export type Handle = string & { readonly __brand: 'Handle' }
export type HandleError = 'handleRequired' | 'handleLength' | 'handleChars' | 'handleReserved'

export const HANDLE_MIN = 3
export const HANDLE_MAX = 30

// Provider names are reserved so nobody can publish an official-looking /bca or /gopay.
const RESERVED = new Set<string>([
  ...bankIds, ...ewalletIds, ...linkIds,
  'about', 'abuse', 'account', 'admin', 'api', 'app', 'assets', 'badge', 'bank', 'bayar', 'card', 'contact', 'create',
  'edit', 'favicon', 'fonts', 'help', 'home', 'icons', 'index', 'lang', 'legal', 'login', 'logo', 'logos', 'logout', 'manifest', 'new',
  'node-modules', 'official', 'pay', 'preview', 'privacy', 'public', 'qris', 'report', 'root', 'security', 'settings',
  'signup', 'src', 'static', 'status', 'support', 'system', 'terms', 'well-known', 'www', 'zatech', 'bank-indonesia', 'ojk',
])

export function parseHandle(input: unknown): Result<Handle, HandleError> {
  if (typeof input !== 'string' || input.trim() === '') return err('handleRequired')
  const handle = input.trim().toLowerCase()
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(handle)) return err('handleChars')
  if (handle.length < HANDLE_MIN || handle.length > HANDLE_MAX) return err('handleLength')
  if (RESERVED.has(handle)) return err('handleReserved')
  return ok(handle as Handle)
}

/** Turns "Rina Contoh" into "rina-contoh". Names with no Latin letters give an empty string. */
export const slugify = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, HANDLE_MAX)
    .replace(/^-+|-+$/g, '')

export function suggestHandles(taken: Handle, random: number): Handle[] {
  const base = taken.slice(0, HANDLE_MAX - 5).replace(/-+$/, '')
  return [`${base}-id`, `${base}1`, `pay-${base}`, `${base}-${1000 + Math.floor(random * 9000)}`].flatMap((candidate) => {
    const parsed = parseHandle(candidate)
    return parsed.ok ? [parsed.value] : []
  })
}
