import { isMethodId, type MethodId, type PaymentMethod } from './page.ts'
import { cleanText } from './text.ts'

/** Lives only in the link. The server never stores it. Without `methods` the link shows every account. */
export type PayRequest = { amount?: number; note?: string; methods?: MethodId[] }

export const MAX_NOTE = 60

export type RequestQuery = { amount?: string | undefined; for?: string | undefined; m?: string | undefined }

export function parsePayRequest(query: RequestQuery, available: readonly PaymentMethod[]): PayRequest {
  const amount = /^\d{1,12}$/.test(query.amount ?? '') ? Number(query.amount) : 0
  const note = cleanText(query.for, MAX_NOTE)
  const wanted = new Set((query.m ?? '').split(',').filter(isMethodId))
  const methods = available.map((method) => method.id).filter((id) => wanted.has(id))
  return {
    ...(amount > 0 && { amount }),
    ...(note && { note }),
    ...(methods.length > 0 && methods.length < available.length && { methods }),
  }
}

export const requestedMethods = (methods: readonly PaymentMethod[], request: PayRequest): PaymentMethod[] =>
  methods.filter((method) => !request.methods || request.methods.includes(method.id))

const encode = (text: string): string =>
  encodeURIComponent(text).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)

/** Written by hand because URLSearchParams turns the commas into %2C, which reads badly in a chat. */
export function pageUrl(origin: string, handle: string, request: PayRequest = {}, lang?: string): string {
  const query = [
    request.methods && `m=${request.methods.join(',')}`,
    request.amount && `amount=${request.amount}`,
    request.note && `for=${encode(request.note)}`,
    lang && `lang=${lang}`,
  ].filter(Boolean)
  return `${origin}/${handle}${query.length ? `?${query.join('&')}` : ''}`
}
