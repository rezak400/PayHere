import { Hono, type Context, type MiddlewareHandler } from 'hono'
import { getCookie, setCookie } from 'hono/cookie'
import type { Child } from 'hono/jsx'
import { dictionaries } from '../shared/i18n/index.ts'
import { DEFAULT_LOCALE, isLocale, metaLocale, uiLocale } from '../shared/locales.ts'
import { LANG_COOKIE, SITE_HOST } from '../shared/site.ts'
import { siteMeta } from './meta.ts'
import { HomeView } from './views/home.tsx'
import { Layout } from './views/layout.tsx'
import { NotFoundView, PrivacyView, TermsView } from './views/notices.tsx'

/**
 * The browser enforces the promise on the privacy page: with connect-src and form-action set to
 * 'none', no script or form on this site can send anything anywhere. Vite needs its socket in development.
 */
const connect = import.meta.env.DEV ? "'self' ws:" : "'none'"

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src ${connect}; manifest-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`,
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(), payment=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  // no-transform stops Cloudflare from adding its analytics script to the page.
  'Cache-Control': 'private, no-cache, no-transform',
}

const securityHeaders: MiddlewareHandler = async (c, next) => {
  await next()
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) c.header(name, value)
}

/** The language for the visitor, and the one for link previews. */
function visit(c: Context) {
  const url = new URL(c.req.url)
  const query = url.searchParams.get('lang') ?? undefined
  const locale = uiLocale({ query, cookie: getCookie(c, LANG_COOKIE), acceptLanguage: c.req.header('Accept-Language'), pageLocale: DEFAULT_LOCALE })
  const forMeta = metaLocale({ query, pageLocale: DEFAULT_LOCALE })
  c.header('Vary', 'Accept-Language, Cookie')
  return {
    t: dictionaries[locale],
    locale,
    here: url.pathname,
    meta: { t: dictionaries[forMeta], locale: forMeta, origin: url.origin, lang: isLocale(query) ? query : undefined },
  }
}

const render = (c: Context, document: Child, status: 200 | 404 = 200) => c.html(`<!doctype html>${document}`, status)

const app = new Hono()

app.use(securityHeaders)

/** Browsers keep separate storage for http and https, so accounts saved on one would be missing on the other. */
app.use(async (c, next) => {
  const url = new URL(c.req.url)
  if (url.protocol !== 'http:' || url.hostname !== SITE_HOST) return next()
  url.protocol = 'https:'
  return c.redirect(url.href, 301)
})

app.get('/', (c) => {
  const { t, locale, here, meta } = visit(c)
  return render(
    c,
    <Layout t={t} locale={locale} here={here} title={`${t.brand}: ${t.homeTitle}`} meta={siteMeta('/', meta)} indexable boot={{ t, locale }}>
      <HomeView t={t} />
    </Layout>,
  )
})

app.get('/privacy', (c) => {
  const { t, locale, here, meta } = visit(c)
  return render(
    c,
    <Layout t={t} locale={locale} here={here} title={`${t.privacy} · ${t.brand}`} meta={{ ...siteMeta('/privacy', meta), title: `${meta.t.privacy} · ${meta.t.brand}` }}>
      <PrivacyView t={t} />
    </Layout>,
  )
})

app.get('/terms', (c) => {
  const { t, locale, here, meta } = visit(c)
  return render(
    c,
    <Layout t={t} locale={locale} here={here} title={`${t.terms} · ${t.brand}`} meta={{ ...siteMeta('/terms', meta), title: `${meta.t.terms} · ${meta.t.brand}` }}>
      <TermsView t={t} />
    </Layout>,
  )
})

app.get('/lang', (c) => {
  const to = c.req.query('to')
  const { protocol } = new URL(c.req.url)
  if (isLocale(to)) setCookie(c, LANG_COOKIE, to, { path: '/', maxAge: 31_536_000, sameSite: 'Lax', secure: protocol === 'https:' })
  return c.redirect(['/privacy', '/terms'].find((path) => path === c.req.query('next')) ?? '/')
})

app.notFound((c) => {
  const { t, locale } = visit(c)
  return render(
    c,
    <Layout t={t} locale={locale} here="/" title={`${t.pageMissing} · ${t.brand}`}>
      <NotFoundView t={t} />
    </Layout>,
    404,
  )
})

export default app
