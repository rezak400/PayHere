/** Numbers outside min and max are refused. A number that only differs from the usual length gets a question. */
export type DigitRule = { min: number; max: number; usual?: number }

type AccountProvider = {
  label: string
  /** A file in public/logos. Without one the badge shows the monogram. */
  logo?: string
  monogram: string
  color: string
  digits: DigitRule
  /** Other names people search for. */
  alias?: string
}
export type BadgeLook = { logo?: string; monogram: string; color: string }
export const QRIS_BADGE: BadgeLook = { logo: 'qris', monogram: 'QRIS', color: '#b3142b' }

type LinkRule = { host: string; path: RegExp; query?: string }

/** For the big banks, where the sources agree. Any other length is a typing mistake. */
const exactly = (count: number): DigitRule => ({ min: count, max: count })
/** For banks where sources disagree or are few. A wrong guess here must not lock out a real customer. */
const usually = (usual?: number): DigitRule => ({ min: 7, max: 16, ...(usual && { usual }) })

/**
 * Lengths checked in December 2026. BCA, Mandiri, BRI, BNI and BSI: OCBC's list, quoted by metrotvnews.com and idxchannel.com.
 * blu: blubybcadigital.id. The range of the rest: docs.xendit.co/docs/payout-coverage-indonesia, which allows 7 to 16 for Permata.
 */
export const BANKS = {
  bca: { label: 'BCA', alias: 'bank central asia', logo: 'bca', code: '014', monogram: 'BCA', color: '#0060af', digits: exactly(10) },
  mandiri: { label: 'Mandiri', logo: 'mandiri', code: '008', monogram: 'MDR', color: '#003d79', digits: exactly(13) },
  bri: { label: 'BRI', alias: 'rakyat indonesia', logo: 'bri', code: '002', monogram: 'BRI', color: '#00529c', digits: exactly(15) },
  bni: { label: 'BNI', alias: 'negara indonesia', logo: 'bni', code: '009', monogram: 'BNI', color: '#c74a00', digits: exactly(10) },
  bsi: { label: 'BSI', alias: 'syariah indonesia', logo: 'bsi', code: '451', monogram: 'BSI', color: '#007a72', digits: exactly(10) },
  btn: { label: 'BTN', alias: 'tabungan negara', logo: 'btn', code: '200', monogram: 'BTN', color: '#1b4f9c', digits: usually(16) },
  cimb: { label: 'CIMB Niaga', logo: 'cimb', code: '022', monogram: 'CIMB', color: '#a00000', digits: usually(13) },
  danamon: { label: 'Danamon', logo: 'danamon', code: '011', monogram: 'BDI', color: '#b85000', digits: usually(10) },
  permata: { label: 'Permata', logo: 'permata', code: '013', monogram: 'PRM', color: '#4d7a00', digits: usually() },
  ocbc: { label: 'OCBC', alias: 'nisp', logo: 'ocbc', code: '028', monogram: 'OCBC', color: '#d0021b', digits: usually(12) },
  maybank: { label: 'Maybank', logo: 'maybank', code: '016', monogram: 'MBB', color: '#5c4a00', digits: usually(10) },
  panin: { label: 'Panin', logo: 'panin', code: '019', monogram: 'PNB', color: '#14447f', digits: usually() },
  mega: { label: 'Bank Mega', logo: 'mega', code: '426', monogram: 'MEGA', color: '#a35200', digits: usually(15) },
  uob: { label: 'UOB', alias: 'tmrw', logo: 'uob', code: '023', monogram: 'UOB', color: '#002469', digits: usually() },
  jago: { label: 'Bank Jago', logo: 'jago', code: '542', monogram: 'JAGO', color: '#a34700', digits: usually(12) },
  seabank: { label: 'SeaBank', logo: 'seabank', code: '535', monogram: 'SEA', color: '#c23a00', digits: usually(12) },
  blu: { label: 'Blu by BCA Digital', logo: 'blu', code: '501', monogram: 'BLU', color: '#007a94', digits: usually(12) },
  jenius: { label: 'Jenius (SMBC)', alias: 'btpn', logo: 'jenius', code: '213', monogram: 'JNS', color: '#00728f', digits: usually(11) },
  neo: { label: 'Neo Commerce', alias: 'bnc neobank', logo: 'neo', code: '490', monogram: 'BNC', color: '#7a5c00', digits: usually(16) },
} as const satisfies Record<string, AccountProvider & { code: string }>

export const OTHER_BANK = { label: 'Bank', monogram: 'BANK', color: '#4a5068', digits: { min: 6, max: 20 } } satisfies AccountProvider

const PHONE = { min: 10, max: 13 }
export const EWALLETS = {
  gopay: { label: 'GoPay', logo: 'gopay', monogram: 'GO', color: '#007d98', digits: PHONE },
  ovo: { label: 'OVO', logo: 'ovo', monogram: 'OVO', color: '#4c2a86', digits: PHONE },
  dana: { label: 'DANA', logo: 'dana', monogram: 'DANA', color: '#0f6fd1', digits: PHONE },
  shopeepay: { label: 'ShopeePay', logo: 'shopeepay', monogram: 'SPAY', color: '#c93a1c', digits: PHONE },
  linkaja: { label: 'LinkAja', logo: 'linkaja', monogram: 'LA', color: '#c4161c', digits: PHONE },
} as const satisfies Record<string, AccountProvider>

const PROFILE = /^\/[\w.-]{2,60}\/?$/
export const LINKS = {
  paypal: {
    label: 'PayPal.me', logo: 'paypal', monogram: 'PP', color: '#003087', example: 'paypal.me/rina',
    allow: [
      { host: 'paypal.me', path: /^\/[A-Za-z0-9]{1,40}(\/[\d.]+[A-Za-z]{0,3})?\/?$/ },
      { host: 'www.paypal.me', path: /^\/[A-Za-z0-9]{1,40}(\/[\d.]+[A-Za-z]{0,3})?\/?$/ },
      { host: 'www.paypal.com', path: /^\/paypalme\/[A-Za-z0-9]{1,40}\/?$/ },
      { host: 'paypal.com', path: /^\/paypalme\/[A-Za-z0-9]{1,40}\/?$/ },
    ],
  },
  wise: {
    label: 'Wise', logo: 'wise', monogram: 'W', color: '#2f6b0f', example: 'wise.com/pay/me/rina',
    allow: [{ host: 'wise.com', path: /^\/pay\/(me|business|r)\/[\w-]{2,80}\/?$/ }],
  },
  saweria: {
    label: 'Saweria', monogram: 'SWR', color: '#8a5a00', example: 'saweria.co/rina',
    allow: [{ host: 'saweria.co', path: PROFILE }],
  },
  trakteer: {
    label: 'Trakteer', monogram: 'TRK', color: '#b3202c', example: 'trakteer.id/rina',
    allow: [{ host: 'trakteer.id', path: /^\/[\w.-]{2,60}(\/tip)?\/?$/ }],
  },
  kofi: {
    label: 'Ko-fi', logo: 'kofi', monogram: 'KOFI', color: '#c0392f', example: 'ko-fi.com/rina',
    allow: [{ host: 'ko-fi.com', path: PROFILE }],
  },
  danalink: {
    label: 'DANA link', logo: 'dana', monogram: 'DANA', color: '#0f6fd1', example: 'link.dana.id/minta?full_url=...',
    allow: [
      { host: 'link.dana.id', path: /^\/(minta|qr)(\/[\w-]{4,100})?\/?$/, query: 'full_url' },
      { host: 'qr.dana.id', path: /^\/[\w/-]{4,120}$/ },
    ],
  },
} as const satisfies Record<
  string,
  { label: string; logo?: string; monogram: string; color: string; example: string; allow: readonly LinkRule[] }
>

export type BankId = keyof typeof BANKS
export type EwalletId = keyof typeof EWALLETS
export type LinkId = keyof typeof LINKS

/** A row of the picker, and the key each PaymentMethod stores. */
export type AccountProviderId = BankId | EwalletId | 'other'
export type ProviderId = AccountProviderId | LinkId

export const isBankId = (v: unknown): v is BankId => typeof v === 'string' && Object.hasOwn(BANKS, v)
export const isEwalletId = (v: unknown): v is EwalletId => typeof v === 'string' && Object.hasOwn(EWALLETS, v)
export const isLinkId = (v: unknown): v is LinkId => typeof v === 'string' && Object.hasOwn(LINKS, v)
export const isAccountProviderId = (v: unknown): v is AccountProviderId => v === 'other' || isBankId(v) || isEwalletId(v)

export const bankIds: readonly BankId[] = Object.keys(BANKS).filter(isBankId)
export const ewalletIds: readonly EwalletId[] = Object.keys(EWALLETS).filter(isEwalletId)
export const linkIds: readonly LinkId[] = Object.keys(LINKS).filter(isLinkId)

export function accountProvider(id: AccountProviderId): AccountProvider & { code?: string } {
  if (id === 'other') return OTHER_BANK
  return isBankId(id) ? BANKS[id] : EWALLETS[id]
}

const DANA_HOST = /(^|\.)dana\.id$/

/** Accepts only the provider's own payment pages, and drops anything a provider could treat as a redirect. */
export function normalizeLink(id: LinkId, input: string): string | undefined {
  const text = input.trim()
  if (text.length > 400) return undefined
  const withScheme = /^[a-z][a-z\d+.-]*:/i.test(text) ? text : `https://${text}`
  if (!URL.canParse(withScheme)) return undefined
  const url = new URL(withScheme)
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined
  const rules: readonly LinkRule[] = LINKS[id].allow
  const rule = rules.find((r) => r.host === url.hostname && r.path.test(url.pathname))
  if (!rule) return undefined
  const clean = new URL(url.origin + url.pathname)
  const target = rule.query ? url.searchParams.get(rule.query) : null
  if (rule.query && target !== null) {
    if (!URL.canParse(target)) return undefined
    const inner = new URL(target)
    if (inner.protocol !== 'https:' || inner.username || inner.password || !DANA_HOST.test(inner.hostname)) return undefined
    clean.searchParams.set(rule.query, inner.href)
  }
  return clean.href
}
