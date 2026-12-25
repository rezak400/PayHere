import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import { LOCALES, localeCodes, type Locale } from '../shared/locales.ts'
import { methodLabels, type Page } from '../shared/page.ts'
import { pageUrl, requestedMethods, type PayRequest } from '../shared/request.ts'
import { requestTitle } from '../shared/share.ts'

export type Meta = {
  locale: Locale
  title: string
  description: string
  url: string
  image: string
  imageAlt: string
  siteName: string
}

type MetaContext = { t: Dict; locale: Locale; origin: string; lang?: string | undefined }

const defaultCard = (locale: Locale): string => `/og/${locale}.png`

export function pageMeta(page: Page, request: PayRequest, { t, locale, origin, lang }: MetaContext): Meta {
  const methods = methodLabels(requestedMethods(page.methods, request)).join(', ')
  return {
    locale,
    title: requestTitle(t, page.name, request),
    description: fill(t.payDescription, { methods }),
    // Facebook scrapes og:url again and shows that page, so it has to carry the request too.
    url: pageUrl(origin, page.handle, request, lang),
    image: `${origin}/${page.handle}/card.png?v=${page.cardVersion.toString(36)}`,
    imageAlt: fill(t.cardAlt, { name: page.name }),
    siteName: t.brand,
  }
}

export const siteMeta = (path: string, { t, locale, origin, lang }: MetaContext): Meta => ({
  locale,
  title: `${t.brand}: ${t.homeTitle}`,
  description: t.homeDescription,
  url: origin + path + (lang ? `?lang=${lang}` : ''),
  image: origin + defaultCard(locale),
  imageAlt: t.homeTitle,
  siteName: t.brand,
})

export type MetaTag = { property: string; content: string } | { name: string; content: string }

export function metaTags(meta: Meta): MetaTag[] {
  return [
    { name: 'description', content: meta.description },
    { property: 'og:type', content: 'website' },
    { property: 'og:site_name', content: meta.siteName },
    { property: 'og:title', content: meta.title },
    { property: 'og:description', content: meta.description },
    { property: 'og:url', content: meta.url },
    { property: 'og:locale', content: LOCALES[meta.locale].og },
    ...localeCodes
      .filter((code) => code !== meta.locale)
      .map((code) => ({ property: 'og:locale:alternate', content: LOCALES[code].og })),
    { property: 'og:image', content: meta.image },
    { property: 'og:image:type', content: 'image/png' },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: meta.imageAlt },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: meta.title },
    { name: 'twitter:description', content: meta.description },
    { name: 'twitter:image', content: meta.image },
    { name: 'twitter:image:alt', content: meta.imageAlt },
  ]
}
