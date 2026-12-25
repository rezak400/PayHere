import type { Dict } from './i18n/en.ts'
import { fill } from './i18n/fill.ts'
import { methodLabel, type Page, type PaymentMethod } from './page.ts'
import { accountProvider } from './providers.ts'
import { requestedMethods, type PayRequest } from './request.ts'
import { formatRupiah } from './text.ts'

type Shareable = Pick<Page, 'name' | 'methods'>

export function requestTitle(t: Dict, name: string, { amount, note }: PayRequest): string {
  if (amount && note) return fill(t.titleAmountNote, { name, note, amount: formatRupiah(amount) })
  if (amount) return fill(t.titleAmount, { name, amount: formatRupiah(amount) })
  if (note) return fill(t.titleNote, { name, note })
  return fill(t.titlePay, { name })
}

function methodAsText(t: Dict, method: PaymentMethod): string {
  switch (method.kind) {
    case 'account': {
      const { code } = accountProvider(method.provider)
      const detail = code ? ` (${fill(t.bankCode, { code })})` : ''
      return `*${methodLabel(method)}*${detail}\n${method.number}\n${method.holder}`
    }
    case 'link': return `*${methodLabel(method)}*\n${method.url}`
    case 'qris': return `*QRIS*\n${t.textQris}`
  }
}

/** A ready-to-send chat message with the chosen accounts written out, then the link that shows the same ones. */
export function shareText(t: Dict, page: Shareable, request: PayRequest, url: string): string {
  const ask = [
    request.amount && `${t.amount}: ${formatRupiah(request.amount)}`,
    request.note && `${t.forLabel}: ${request.note}`,
  ].filter(Boolean)
  return [
    fill(t.shareGreeting, { name: page.name }),
    ...requestedMethods(page.methods, request).map((method) => methodAsText(t, method)),
    ...(ask.length ? [ask.join('\n')] : []),
    url,
  ].join('\n\n')
}

export const whatsappUrl = (text: string): string => `https://wa.me/?text=${encodeURIComponent(text)}`

export type ShareTarget = { id: string; label: string; href: string }

export function shareTargets(text: string, url: string): ShareTarget[] {
  const both = encodeURIComponent(`${text}\n${url}`)
  const [t, u] = [encodeURIComponent(text), encodeURIComponent(url)]
  return [
    { id: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${u}&text=${t}` },
    { id: 'x', label: 'X', href: `https://x.com/intent/post?text=${t}&url=${u}` },
    { id: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { id: 'line', label: 'LINE', href: `https://line.me/R/share?text=${both}` },
  ]
}

export const escapeXml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export const embedHtml = (label: string, url: string): string =>
  `<a href="${escapeXml(url)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background:#2536d9;color:#fff;font:700 16px/1.2 system-ui,sans-serif;text-decoration:none">${escapeXml(label)}</a>`

export const embedMarkdown = (label: string, url: string, badge: string): string =>
  `[![${label.replace(/[\\[\]]/g, '\\$&')}](${badge})](${url})`
