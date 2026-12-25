import type { Dict } from './i18n/en'
import { fill } from './i18n/fill'
import { methodLabel, type Page } from './page'
import { accountProvider } from './providers'
import type { PayRequest } from './request'
import { formatRupiah } from './text'

type Shareable = Pick<Page, 'name' | 'methods'>

export function requestTitle(t: Dict, name: string, { amount, note }: PayRequest): string {
  if (amount && note) return fill(t.titleAmountNote, { name, note, amount: formatRupiah(amount) })
  if (amount) return fill(t.titleAmount, { name, amount: formatRupiah(amount) })
  if (note) return fill(t.titleNote, { name, note })
  return fill(t.titlePay, { name })
}

/** The whole page as chat text, for people who would rather read numbers than open a link. */
export function pageAsText(t: Dict, page: Shareable, request: PayRequest, url: string): string {
  const blocks = page.methods.map((method) => {
    switch (method.kind) {
      case 'account': {
        const { code } = accountProvider(method.provider)
        return `*${methodLabel(method)}*${code ? ` (${code})` : ''}\n${method.number}\n${method.holder}`
      }
      case 'link': return `*${methodLabel(method)}*\n${method.url}`
      case 'qris': return `*QRIS*\n${url}`
    }
  })
  return [requestTitle(t, page.name, request), ...blocks, t.checkName, url].join('\n\n')
}

export type ShareTarget = { id: string; label: string; href: string }

export function shareTargets(text: string, url: string): ShareTarget[] {
  const both = encodeURIComponent(`${text}\n${url}`)
  const [t, u] = [encodeURIComponent(text), encodeURIComponent(url)]
  return [
    { id: 'whatsapp', label: 'WhatsApp', href: `https://wa.me/?text=${both}` },
    { id: 'telegram', label: 'Telegram', href: `https://t.me/share/url?url=${u}&text=${t}` },
    { id: 'x', label: 'X', href: `https://x.com/intent/post?text=${t}&url=${u}` },
    { id: 'facebook', label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { id: 'line', label: 'LINE', href: `https://line.me/R/share?text=${both}` },
  ]
}

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export const embedHtml = (label: string, url: string): string =>
  `<a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;border-radius:6px;background:#2536d9;color:#fff;font:700 16px/1.2 system-ui,sans-serif;text-decoration:none">${escapeHtml(label)}</a>`

export const embedMarkdown = (label: string, url: string, badge: string): string =>
  `[![${label.replace(/[\\[\]]/g, '\\$&')}](${badge})](${url})`
