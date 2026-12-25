export const LOCALES = {
  id: { name: 'Bahasa Indonesia', dir: 'ltr', og: 'id_ID' },
  en: { name: 'English', dir: 'ltr', og: 'en_US' },
  ms: { name: 'Bahasa Melayu', dir: 'ltr', og: 'ms_MY' },
  jv: { name: 'Basa Jawa', dir: 'ltr', og: 'jv_ID' },
  su: { name: 'Basa Sunda', dir: 'ltr', og: 'su_ID' },
  zh: { name: '简体中文', dir: 'ltr', og: 'zh_CN' },
  ja: { name: '日本語', dir: 'ltr', og: 'ja_JP' },
  ko: { name: '한국어', dir: 'ltr', og: 'ko_KR' },
  ar: { name: 'العربية', dir: 'rtl', og: 'ar_AR' },
  es: { name: 'Español', dir: 'ltr', og: 'es_ES' },
} as const satisfies Record<string, { name: string; dir: 'ltr' | 'rtl'; og: string }>

export type Locale = keyof typeof LOCALES

export const DEFAULT_LOCALE: Locale = 'id'

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && Object.hasOwn(LOCALES, value)

export const localeCodes: readonly Locale[] = Object.keys(LOCALES).filter(isLocale)

// Older Android and Java builds still send the pre-1989 codes for Indonesian and Javanese.
const LEGACY_CODES: Record<string, Locale> = { in: 'id', jw: 'jv' }

export function matchAcceptLanguage(header: string | undefined): Locale | undefined {
  if (!header) return undefined
  return header
    .split(',')
    .map((part) => {
      const [tag = '', ...params] = part.trim().toLowerCase().split(';')
      const q = params.map((p) => /^\s*q=([\d.]+)$/.exec(p)?.[1]).find(Boolean)
      const base = tag.split('-')[0] ?? ''
      return { locale: LEGACY_CODES[base] ?? base, q: q === undefined ? 1 : Number(q) }
    })
    .filter((entry): entry is { locale: Locale; q: number } => isLocale(entry.locale) && entry.q > 0)
    .sort((a, b) => b.q - a.q)[0]?.locale
}

export type LocaleSignals = {
  query: string | undefined
  cookie: string | undefined
  acceptLanguage: string | undefined
  pageLocale: Locale
}

/** What the visitor reads. */
export function uiLocale({ query, cookie, acceptLanguage, pageLocale }: LocaleSignals): Locale {
  if (isLocale(query)) return query
  if (isLocale(cookie)) return cookie
  return matchAcceptLanguage(acceptLanguage) ?? pageLocale
}

/** What a link preview says. It ignores the cookie and Accept-Language, which describe the crawler. */
export const metaLocale = ({ query, pageLocale }: Pick<LocaleSignals, 'query' | 'pageLocale'>): Locale =>
  isLocale(query) ? query : pageLocale
