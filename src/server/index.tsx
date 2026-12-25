import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { getCookie, setCookie } from 'hono/cookie'
import { csrf } from 'hono/csrf'
import { HTTPException } from 'hono/http-exception'
import { parseHandle } from '../shared/handle.ts'
import { dictionaries } from '../shared/i18n/index.ts'
import { fill } from '../shared/i18n/fill.ts'
import { DEFAULT_LOCALE, isLocale, localeCodes, metaLocale, uiLocale, type Locale } from '../shared/locales.ts'
import type { Child } from 'hono/jsx'
import type { Page } from '../shared/page.ts'
import { parsePayRequest } from '../shared/request.ts'
import { requestTitle } from '../shared/share.ts'
import { LANG_COOKIE } from '../shared/site.ts'
import { cleanText } from '../shared/text.ts'
import type { BuilderBoot, CardText } from '../ui/boot.ts'
import { api } from './api.ts'
import { badgeSvg } from './badge.ts'
import { findCard, findPage, insertReport } from './db.ts'
import { image, rateLimit, securityHeaders, type App } from './http.ts'
import { pageMeta, siteMeta, type Meta } from './meta.ts'
import { EditView, HomeView } from './views/builder.tsx'
import { Layout } from './views/layout.tsx'
import { NotFoundView, PrivacyView, REPORT_REASONS, ReportView, TermsView } from './views/notices.tsx'
import { PayView } from './views/pay.tsx'

type Ctx = Context<App>

const cardText = Object.fromEntries(
  localeCodes.map((code) => [code, { payTo: dictionaries[code].payTo, payHere: dictionaries[code].payHere }]),
) as Record<Locale, CardText>

/** Everything a view needs to know about the visitor and the link that brought them. */
function visit(c: Ctx, pageLocale: Locale = DEFAULT_LOCALE) {
  const url = new URL(c.req.url)
  const query = url.searchParams.get('lang') ?? undefined
  const locale = uiLocale({ query, cookie: getCookie(c, LANG_COOKIE), acceptLanguage: c.req.header('Accept-Language'), pageLocale })
  const forMeta = metaLocale({ query, pageLocale })
  url.searchParams.delete('lang')
  c.header('Vary', 'Accept-Language, Cookie')
  return {
    t: dictionaries[locale],
    locale,
    here: url.pathname + url.search,
    origin: url.origin,
    meta: { t: dictionaries[forMeta], locale: forMeta, origin: url.origin, lang: isLocale(query) ? query : undefined },
  }
}

const render = (c: Ctx, document: Child, status: 200 | 404 = 200) => c.html(`<!doctype html>${document}`, status)

function notFound(c: Ctx, options: { free?: string } = {}) {
  const { t, locale, here } = visit(c)
  const free = parseHandle(options.free)
  return render(
    c,
    <Layout t={t} locale={locale} here={here} title={`${t.pageMissing} · ${t.brand}`}>
      <NotFoundView t={t} {...(free.ok && { free: free.value })} />
    </Layout>,
    404,
  )
}

/** Loads the page named in the path, or answers with a redirect to its lowercase address or a 404. */
async function withPage(c: Ctx, respond: (page: Page) => Response | Promise<Response>): Promise<Response> {
  const raw = c.req.param('handle') ?? ''
  const handle = parseHandle(raw)
  if (!handle.ok) return notFound(c)
  if (handle.value !== raw) {
    const url = new URL(c.req.url)
    return c.redirect(url.pathname.toLowerCase() + url.search, 301)
  }
  const page = await findPage(c.env.DB, handle.value)
  return page ? respond(page) : notFound(c, { free: raw })
}

const app = new Hono<App>()

app.use(securityHeaders)
app.route('/api', api)

app.get('/', (c) => {
  const { t, locale, here, meta } = visit(c)
  const handle = parseHandle(c.req.query('handle'))
  const boot: BuilderBoot = { t, locale, cardText, source: { mode: 'create', handle: handle.ok ? handle.value : '' } }
  return render(
    c,
    <Layout t={t} locale={locale} here={here} title={`${t.brand}: ${t.homeTitle}`} meta={siteMeta('/', meta)} indexable script={{ name: 'builder', boot }}>
      <HomeView t={t} locale={locale} />
    </Layout>,
  )
})

app.get('/privacy', (c) => {
  const { t, locale, here, meta } = visit(c)
  const page: Meta = { ...siteMeta('/privacy', meta), title: `${meta.t.privacyTitle} · ${meta.t.brand}` }
  return render(
    c,
    <Layout t={t} locale={locale} here={here} title={`${t.privacyTitle} · ${t.brand}`} meta={page}>
      <PrivacyView t={t} />
    </Layout>,
  )
})

app.get('/terms', (c) => {
  const { t, locale, here, meta } = visit(c)
  const page: Meta = { ...siteMeta('/terms', meta), title: `${meta.t.terms} · ${meta.t.brand}` }
  return render(
    c,
    <Layout t={t} locale={locale} here={here} title={`${t.terms} · ${t.brand}`} meta={page}>
      <TermsView t={t} />
    </Layout>,
  )
})

app.get('/lang', (c) => {
  const to = c.req.query('to')
  const { origin, protocol } = new URL(c.req.url)
  if (isLocale(to)) setCookie(c, LANG_COOKIE, to, { path: '/', maxAge: 31_536_000, sameSite: 'Lax', secure: protocol === 'https:' })
  const next = new URL(URL.canParse(c.req.query('next') ?? '/', origin) ? (c.req.query('next') ?? '/') : '/', origin)
  return c.redirect(next.origin === origin ? next.pathname + next.search : '/')
})

app.get('/:handle', (c) =>
  withPage(c, (page) => {
    const { t, locale, here, origin, meta } = visit(c, page.locale)
    const request = parsePayRequest(c.req.query(), page.methods)
    return render(
    c,
      <Layout t={t} locale={locale} here={here} title={`${requestTitle(t, page.name, request)} · ${t.brand}`} meta={pageMeta(page, request, meta)} script={{ name: 'pay', boot: { t, locale, page, request } }}>
        <PayView t={t} page={page} request={request} origin={origin} />
      </Layout>,
    )
  }),
)

app.get('/:handle/edit', (c) =>
  withPage(c, (page) => {
    const { t, locale, here } = visit(c, page.locale)
    const boot: BuilderBoot = { t, locale, cardText, source: { mode: 'edit', page } }
    return render(
    c,
      <Layout t={t} locale={locale} here={here} title={`${t.editTitle} · ${t.brand}`} script={{ name: 'builder', boot }}>
        <EditView t={t} locale={locale} page={page} />
      </Layout>,
    )
  }),
)

const report = (c: Ctx, page: Page, sent: boolean) => {
  const { t, locale, here } = visit(c, page.locale)
  return render(
    c,
    <Layout t={t} locale={locale} here={here} title={`${fill(t.reportTitle, { name: page.name })} · ${t.brand}`}>
      <ReportView t={t} page={page} sent={sent} />
    </Layout>,
  )
}

app.get('/:handle/report', (c) => withPage(c, (page) => report(c, page, false)))

app.post('/:handle/report', csrf(), rateLimit('WRITE_LIMIT'), bodyLimit({ maxSize: 8 * 1024 }), (c) =>
  withPage(c, async (page) => {
    const form = await c.req.parseBody()
    const reason = REPORT_REASONS.find((known) => known === form.reason) ?? 'other'
    await insertReport(c.env.DB, { handle: page.handle, reason, details: cleanText(form.details, 500), now: Date.now() })
    return report(c, page, true)
  }),
)

app.get('/:handle/card.png', (c) =>
  withPage(c, async (page) => {
    const png = await findCard(c.env.DB, page.handle)
    if (png) return image(c, png, 'image/png')
    const fallback = await c.env.ASSETS.fetch(new URL(`/og/${page.locale}.png`, c.req.url))
    return image(c, new Uint8Array(await fallback.arrayBuffer()), 'image/png')
  }),
)

app.get('/:handle/badge.svg', (c) =>
  withPage(c, (page) => image(c, badgeSvg(fill(dictionaries[page.locale].titlePay, { name: page.name })), 'image/svg+xml')),
)

app.notFound((c) => notFound(c))

app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse()
  console.error(JSON.stringify({ event: 'unhandled', path: c.req.path, message: error.message, stack: error.stack }))
  return c.text('Something went wrong. Please try again.', 500)
})

export default app
