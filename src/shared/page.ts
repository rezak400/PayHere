import {
  accountProvider, isAccountProviderId, isEwalletId, isLinkId, LINKS, normalizeLink, type AccountProviderId, type LinkId,
  QRIS_BADGE, type BadgeLook,
} from './providers.ts'
import { parseQris, type QrisError } from './qris.ts'
import { err, isRecord, ok, type Result } from './result.ts'
import { cleanText, groupDigits } from './text.ts'

/** Tells the methods of one page apart. It never leaves the browser. */
export type MethodId = string & { readonly __brand: 'MethodId' }

export type AccountMethod = { id: MethodId; kind: 'account'; provider: AccountProviderId; customName?: string; number: string; holder: string }
export type LinkMethod = { id: MethodId; kind: 'link'; provider: LinkId; url: string }
export type QrisMethod = { id: MethodId; kind: 'qris'; payload: string }
export type PaymentMethod = AccountMethod | LinkMethod | QrisMethod

/** Everything one person saves. It lives in their browser and in the links they send. */
export type Page = { name: string; methods: [PaymentMethod, ...PaymentMethod[]] }

export const MAX_METHODS = 20
export const MAX_NAME = 60

export type MethodField = 'provider' | 'customName' | 'number' | 'holder' | 'url' | 'payload'
export type FieldError =
  | QrisError
  | 'nameRequired' | 'nameLong'
  | 'methodsRequired' | 'methodsMany' | 'methodInvalid'
  | 'customNameRequired' | 'holderRequired' | 'numberRequired' | 'numberLength' | 'phoneInvalid' | 'linkInvalid'
export type MethodIssue = { field: MethodField; code: FieldError }
export type PageIssue = { field: 'name' | 'methods' | `methods.${number}.${MethodField}`; code: FieldError }

export const isMethodId = (value: unknown): value is MethodId => typeof value === 'string' && /^[a-z0-9]{4}$/.test(value)

/** Links carry no ids, so the ones they need come from the position. */
export const methodIdAt = (index: number): string => `m${String(index).padStart(3, '0')}`

export function newMethodId(methods: readonly PaymentMethod[]): MethodId {
  const id = Array.from(crypto.getRandomValues(new Uint8Array(4)), (byte) => (byte % 36).toString(36)).join('')
  return isMethodId(id) && !methods.some((method) => method.id === id) ? id : newMethodId(methods)
}

/** Digits only. Indonesian mobile numbers written as +62 or 62 become 08. */
export function normalizeNumber(provider: AccountProviderId, input: string): string {
  const digits = input.replace(/[^0-9]/g, '')
  return isEwalletId(provider) ? digits.replace(/^(62)?0?(?=8)/, '0') : digits
}

function parseNumber(provider: AccountProviderId, input: unknown): Result<string, FieldError> {
  if (typeof input !== 'string' || !input.trim()) return err('numberRequired')
  if (!/^\+?[\d\s.()-]+$/.test(input.trim())) return err(isEwalletId(provider) ? 'phoneInvalid' : 'numberLength')
  const number = normalizeNumber(provider, input)
  const { min, max } = accountProvider(provider).digits
  if (isEwalletId(provider)) return /^08/.test(number) && number.length >= min && number.length <= max ? ok(number) : err('phoneInvalid')
  return number.length >= min && number.length <= max ? ok(number) : err('numberLength')
}

export function parseMethod(input: unknown): Result<PaymentMethod, MethodIssue[]> {
  if (!isRecord(input) || !isMethodId(input.id)) return err([{ field: 'provider', code: 'methodInvalid' }])
  const { id } = input
  switch (input.kind) {
    case 'account': {
      const { provider } = input
      if (!isAccountProviderId(provider)) return err([{ field: 'provider', code: 'methodInvalid' }])
      const issues: MethodIssue[] = []
      const customName = cleanText(input.customName, 30)
      if (provider === 'other' && !customName) issues.push({ field: 'customName', code: 'customNameRequired' })
      const number = parseNumber(provider, input.number)
      if (!number.ok) issues.push({ field: 'number', code: number.error })
      const holder = cleanText(input.holder, MAX_NAME)
      if (!holder) issues.push({ field: 'holder', code: 'holderRequired' })
      if (!number.ok || issues.length) return err(issues)
      return ok({ id, kind: 'account', provider, ...(provider === 'other' && { customName }), number: number.value, holder })
    }
    case 'link': {
      const { provider } = input
      if (!isLinkId(provider)) return err([{ field: 'provider', code: 'methodInvalid' }])
      const url = typeof input.url === 'string' ? normalizeLink(provider, input.url) : undefined
      return url ? ok({ id, kind: 'link', provider, url }) : err([{ field: 'url', code: 'linkInvalid' }])
    }
    case 'qris': {
      const qris = parseQris(input.payload)
      return qris.ok ? ok({ id, kind: 'qris', payload: qris.value.payload }) : err([{ field: 'payload', code: qris.error }])
    }
    default:
      return err([{ field: 'provider', code: 'methodInvalid' }])
  }
}

/** The one validator for a page. It checks the form, the saved accounts and every link that is opened. */
export function parsePage(input: unknown): Result<Page, PageIssue[]> {
  const raw = isRecord(input) ? input : {}
  const issues: PageIssue[] = []

  const name = cleanText(raw.name, Infinity)
  if (!name) issues.push({ field: 'name', code: 'nameRequired' })
  else if ([...name].length > MAX_NAME) issues.push({ field: 'name', code: 'nameLong' })

  const list = Array.isArray(raw.methods) ? raw.methods : []
  if (list.length > MAX_METHODS) issues.push({ field: 'methods', code: 'methodsMany' })
  const ids = new Set<MethodId>()
  const methods = list.slice(0, MAX_METHODS).flatMap((item, index) => {
    const parsed = parseMethod(item)
    if (parsed.ok && ids.has(parsed.value.id)) issues.push({ field: `methods.${index}.provider`, code: 'methodInvalid' })
    if (parsed.ok) {
      ids.add(parsed.value.id)
      return [parsed.value]
    }
    issues.push(...parsed.error.map(({ field, code }): PageIssue => ({ field: `methods.${index}.${field}`, code })))
    return []
  })
  if (!list.length) issues.push({ field: 'methods', code: 'methodsRequired' })

  const [first, ...rest] = methods
  return issues.length || !first ? err(issues) : ok({ name, methods: [first, ...rest] })
}

export function methodLabel(method: PaymentMethod): string {
  switch (method.kind) {
    case 'account': return method.customName ?? accountProvider(method.provider).label
    case 'link': return LINKS[method.provider].label
    case 'qris': return 'QRIS'
  }
}

export function methodBadge(method: PaymentMethod): BadgeLook {
  switch (method.kind) {
    case 'account': return accountProvider(method.provider)
    case 'link': return LINKS[method.provider]
    case 'qris': return QRIS_BADGE
  }
}

export function methodSummary(method: PaymentMethod): { number: string; holder: string } {
  switch (method.kind) {
    case 'account': return { number: groupDigits(method.number).join(' '), holder: method.holder }
    case 'link': return { number: method.url.replace('https://', ''), holder: '' }
    case 'qris': {
      const qris = parseQris(method.payload)
      return { number: '', holder: qris.ok ? qris.value.merchant : '' }
    }
  }
}
