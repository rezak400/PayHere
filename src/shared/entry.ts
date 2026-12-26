import { normalizeNumber, type PaymentMethod } from './page.ts'
import { accountProvider, isEwalletId, type AccountProviderId } from './providers.ts'

/** How a number looks while someone types it. Only "done" needs no second look. */
export type NumberState = 'empty' | 'start' | 'short' | 'long' | 'unusual' | 'done'

/** The beginnings of 08 and of +62 8, which turns into 08 with the next digit. */
const PHONE_START = /^(0|6|62|620|08\d*)$/

export function numberState(provider: AccountProviderId, number: string): NumberState {
  const { min, max, usual } = accountProvider(provider).digits
  if (!number) return 'empty'
  if (isEwalletId(provider) && !PHONE_START.test(number)) return 'start'
  if (number.length > max) return 'long'
  if (number.length < min) return 'short'
  return usual && number.length !== usual ? 'unusual' : 'done'
}

/** Finds the number in a copied text, such as a whole message with a bank code and a name. */
export function numberIn(provider: AccountProviderId, text: string): string {
  const { code } = accountProvider(provider)
  // A code in brackets is never part of the number. Without brackets it could be, so the whole number is tried first.
  const clean = code ? text.normalize('NFKC').replaceAll(`(${code})`, '\n') : text.normalize('NFKC')
  const parts = clean.match(/\+?\d[\d .()-]*/g) ?? []
  const withoutCode = code ? parts.filter((part) => part.startsWith(`${code} `)).map((part) => part.slice(code.length)) : []
  const all = parts.map((part) => normalizeNumber(provider, part))
  const found = [...all, ...withoutCode.map((part) => normalizeNumber(provider, part))]
  for (const state of ['done', 'unusual'] as const) {
    const match = found.find((number) => numberState(provider, number) === state)
    if (match) return match
  }
  return all.join('')
}

/** True when the list already holds this account, apart from the one being changed. */
export const isDuplicate = (method: PaymentMethod, others: readonly PaymentMethod[]): boolean =>
  others.some((other) => {
    if (other.id === method.id) return false
    if (other.kind === 'account' && method.kind === 'account') {
      return other.provider === method.provider && other.number === method.number && other.customName === method.customName
    }
    if (other.kind === 'link' && method.kind === 'link') return other.url === method.url
    return other.kind === 'qris' && method.kind === 'qris' && other.payload === method.payload
  })
