import { cleanText } from './text'

/** Lives only in the link. The server never stores it. */
export type PayRequest = { amount?: number; note?: string }

export const MAX_NOTE = 60
export const MAX_AMOUNT = 999_999_999_999

export function parsePayRequest(query: { amount?: string | undefined; for?: string | undefined }): PayRequest {
  const amount = /^\d{1,12}$/.test(query.amount ?? '') ? Number(query.amount) : 0
  const note = cleanText(query.for, MAX_NOTE)
  return { ...(amount > 0 && { amount }), ...(note && { note }) }
}

export function pageUrl(origin: string, handle: string, request: PayRequest = {}, lang?: string): string {
  const url = new URL(`/${handle}`, origin)
  if (request.amount) url.searchParams.set('amount', String(request.amount))
  if (request.note) url.searchParams.set('for', request.note)
  if (lang) url.searchParams.set('lang', lang)
  return url.href
}
