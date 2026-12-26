import type { Dict } from './i18n/en.ts'
import { fill } from './i18n/fill.ts'
import { methodLabel, type Page, type PaymentMethod } from './page.ts'
import { accountProvider } from './providers.ts'
import { parseQris } from './qris.ts'
import { formatRupiah } from './text.ts'

/** What the sender asks for, beside the accounts. Both parts are optional. */
export type PayRequest = { amount?: number; note?: string }

export const MAX_NOTE = 60

function methodAsText(t: Dict, method: PaymentMethod, withImage: boolean): string {
  switch (method.kind) {
    case 'account': {
      const { code } = accountProvider(method.provider)
      const detail = code ? ` (${fill(t.bankCode, { code })})` : ''
      return `*${methodLabel(method)}*${detail}\n${method.number}\n${method.holder}`
    }
    case 'link': return `*${methodLabel(method)}*\n${method.url}`
    case 'qris': {
      const qris = parseQris(method.payload)
      return `*QRIS*\n${qris.ok ? `${qris.value.merchant}\n` : ''}${withImage ? t.textQrisImage : t.textQris}`
    }
  }
}

/** A ready-to-send chat message with the chosen accounts written out. With the image attached, it points at the QR code there. */
export function shareText(t: Dict, { name, methods }: Page, request: PayRequest, { withImage = false } = {}): string {
  const ask = [
    request.amount && `${t.amount}: ${formatRupiah(request.amount)}`,
    request.note && `${t.forLabel}: ${request.note}`,
  ].filter(Boolean)
  return [
    fill(t.shareGreeting, { name }),
    ...methods.map((method) => methodAsText(t, method, withImage)),
    ...(ask.length ? [ask.join('\n')] : []),
  ].join('\n\n')
}

export const whatsappUrl = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`
