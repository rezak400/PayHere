import type { Dict } from '../shared/i18n/en.ts'
import { LOCALES, localeCodes, type Locale } from '../shared/locales.ts'

export type Meta = { locale: Locale; title: string; description: string; url: string; image: string; imageAlt: string; siteName: string }

type MetaContext = { t: Dict; locale: Locale; origin: string; lang?: string | undefined }

export const siteMeta = (path: string, { t, locale, origin, lang }: MetaContext): Meta => ({
  locale,
  title: `${t.brand}: ${t.homeTitle}`,
  description: t.homeDescription,
  url: origin + path + (lang ? `?lang=${lang}` : ''),
  image: `${origin}/og/${locale}.png?v=${__BUILD_ID__}`,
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
