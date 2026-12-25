// End-to-end check of the HTTP contract against a running dev server.
// Run `npm run dev` first, then `npm run e2e`.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { newEditKey } from '../src/shared/edit-key.ts'
import { fakeQris } from '../tests/fixtures.ts'

const origin = process.env.ORIGIN ?? 'http://localhost:5183'
const handle = `e2e-${Date.now().toString(36)}`
const key = newEditKey()
const ip = `203.0.113.${Math.floor(Math.random() * 250)}`
const WHATSAPP = 'WhatsApp/2.24.20.89 A'

type Options = { method?: string; key?: string; body?: BodyInit; type?: string; headers?: Record<string, string> }
const call = (path: string, { method = 'GET', key, body, type, headers }: Options = {}) =>
  fetch(origin + path, {
    method,
    redirect: 'manual',
    ...(body !== undefined && { body }),
    headers: {
      'CF-Connecting-IP': ip,
      ...(key && { Authorization: `Bearer ${key}` }),
      ...(type && { 'Content-Type': type }),
      ...headers,
    },
  })

const decode = (html: string): string => html.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const metaOf = (html: string, name: string): string | undefined => {
  const content = new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`).exec(html)?.[1]
  return content === undefined ? undefined : decode(content)
}
const crawl = async (path: string, language = 'fr-FR,es;q=0.9') =>
  (await call(path, { headers: { 'User-Agent': WHATSAPP, 'Accept-Language': language } })).text()

let checks = 0
const step = async (name: string, run: () => Promise<void>): Promise<void> => {
  await run()
  checks++
  console.log(`ok  ${name}`)
}

const page = {
  handle,
  name: 'Rina "Contoh" <b>',
  locale: 'en',
  methods: [
    { id: 'bca1', kind: 'account', provider: 'bca', number: '123 456 7890', holder: 'Rina Contoh' },
    { id: 'gopa', kind: 'account', provider: 'gopay', number: '+62 812 0000 0000', holder: 'Rina Contoh' },
    { id: 'payp', kind: 'link', provider: 'paypal', url: 'paypal.me/rinacontoh' },
    { id: 'qris', kind: 'qris', payload: fakeQris() },
  ],
}
const send = (path: string, method: string, body: unknown, withKey = key) =>
  call(path, { method, key: withKey, body: JSON.stringify(body), type: 'application/json' })

await step('a free handle reports free', async () => {
  assert.deepEqual(await (await call(`/api/handles/${handle}`)).json(), { status: 'free' })
})

await step('creating a page needs an edit key and valid data', async () => {
  assert.equal((await call('/api/pages', { method: 'POST', body: JSON.stringify(page) })).status, 401)
  const phishing = { ...page, methods: [{ id: 'aaaa', kind: 'link', provider: 'paypal', url: 'https://paypal.me.evil.example/x' }] }
  const response = await send('/api/pages', 'POST', phishing)
  assert.equal(response.status, 422)
  assert.deepEqual(await response.json(), { error: 'invalid', issues: [{ field: 'methods.0.url', code: 'linkInvalid' }] })
})

await step('a page is created, and a retry with the same key also succeeds', async () => {
  const response = await send('/api/pages', 'POST', page)
  assert.equal(response.status, 201)
  assert.deepEqual(await response.json(), { handle })
  assert.equal((await send('/api/pages', 'POST', page)).status, 200)
})

await step('nobody else can take the handle, and they get a suggestion', async () => {
  const response = await send('/api/pages', 'POST', page, newEditKey())
  assert.equal(response.status, 409)
  assert.deepEqual(await response.json(), { error: 'handleTaken', suggestion: `${handle}-id` })
})

await step('the page works without JavaScript', async () => {
  const html = await (await call(`/${handle}`)).text()
  assert.match(html, /data-copy="1234567890"/)
  assert.match(html, /data-copy="081200000000"/)
  assert.match(html, /href="https:\/\/paypal\.me\/rinacontoh"/)
  assert.match(html, /WARUNG CONTOH/)
  assert.ok(html.includes('Rina &quot;Contoh&quot; &lt;b&gt;') && !html.includes('Contoh" <b>'))
})

await step('WhatsApp reads a full preview in the page language', async () => {
  const html = await crawl(`/${handle}`)
  assert.equal(metaOf(html, 'og:title'), 'Pay Rina "Contoh" <b>')
  assert.equal(metaOf(html, 'og:description'), 'BCA, GoPay, PayPal.me, QRIS. Copy the number in one tap.')
  assert.equal(metaOf(html, 'og:url'), `${origin}/${handle}`)
  assert.equal(metaOf(html, 'og:type'), 'website')
  assert.equal(metaOf(html, 'og:site_name'), 'Pay Here')
  assert.equal(metaOf(html, 'og:locale'), 'en_US')
  assert.equal(html.match(/og:locale:alternate/g)?.length, 9)
  assert.equal(metaOf(html, 'og:image:width'), '1200')
  assert.equal(metaOf(html, 'og:image:height'), '630')
  assert.equal(metaOf(html, 'og:image:alt'), 'Payment slip for Rina "Contoh" <b>')
  assert.equal(metaOf(html, 'twitter:card'), 'summary_large_image')
  assert.equal(metaOf(html, 'robots'), 'noindex')
  assert.match(metaOf(html, 'og:image') ?? '', new RegExp(`^${origin}/${handle}/card\\.png\\?v=\\w+$`))
  assert.ok(!html.slice(0, html.indexOf('</head>')).includes('1234567890'), 'no account number in the head')
})

await step('a request shows up in the page and in the preview', async () => {
  const html = await crawl(`/${handle}?amount=50000&for=Dinner`)
  assert.equal(metaOf(html, 'og:title'), 'Dinner: Rp50.000 to Rina "Contoh" <b>')
  assert.equal(metaOf(html, 'og:url'), `${origin}/${handle}?amount=50000&for=Dinner`)
  assert.match(html, /data-copy="50000"/)
  assert.doesNotMatch(await crawl(`/${handle}?for=<script>alert(1)</script>`), /<script>alert/)
})

await step('a selection shows only the chosen accounts and ignores unknown ids', async () => {
  const html = await crawl(`/${handle}?m=gopa,zzzz,qris&amount=50000`)
  const slip = html.slice(html.indexOf('<article'), html.indexOf('</article>'))
  assert.match(slip, /081200000000/)
  assert.match(slip, /WARUNG CONTOH/)
  assert.doesNotMatch(slip, /1234567890|paypal/)
  assert.equal(metaOf(html, 'og:description'), 'GoPay, QRIS. Copy the number in one tap.')
  assert.equal(metaOf(html, 'og:url'), `${origin}/${handle}?m=gopa,qris&amount=50000`)
  assert.ok(html.includes(`href="${origin}/${handle}?amount=50000"`), 'the show-all link keeps the amount')
  assert.match(await crawl(`/${handle}?m=zzzz`), /1234567890/)
})

await step('?lang changes the page and the preview, and Arabic runs right to left', async () => {
  const html = await crawl(`/${handle}?lang=ar`)
  assert.match(html, /<html lang="ar" dir="rtl">/)
  assert.equal(metaOf(html, 'og:locale'), 'ar_AR')
  assert.match(html, /<span class="digits" dir="ltr">/)
})

await step('the language menu sets a cookie and never leaves the site', async () => {
  const response = await call(`/lang?to=ja&next=${encodeURIComponent(`/${handle}?amount=5`)}`)
  assert.equal(response.headers.get('location'), `/${handle}?amount=5`)
  const cookie = response.headers.get('set-cookie') ?? ''
  assert.match(cookie, /^lang=ja/)
  assert.match(await (await call(`/${handle}`, { headers: { Cookie: 'lang=ja' } })).text(), /<html lang="ja"/)
  for (const next of ['https://evil.example/x', '//evil.example', '/\\evil.example']) {
    assert.equal((await call(`/lang?to=ja&next=${encodeURIComponent(next)}`)).headers.get('location'), '/')
  }
})

const png = await readFile(new URL('../public/og/en.png', import.meta.url))
const card = (body: BodyInit, type = 'image/png', withKey = key) => call(`/api/pages/${handle}/card`, { method: 'PUT', key: withKey, body, type })

await step('without a card the preview falls back to the standard one', async () => {
  assert.ok(Buffer.from(await (await call(`/${handle}/card.png`)).arrayBuffer()).equals(png))
})

await step('the card upload takes only a 1200x630 PNG up to 300 KB, from the owner', async () => {
  const resized = Buffer.from(png)
  resized.writeUInt32BE(1201, 16)
  assert.equal((await card(resized)).status, 415)
  assert.equal((await card(Buffer.from('<svg onload=alert(1)>'.repeat(10)))).status, 415)
  assert.equal((await card(png, 'text/html')).status, 415)
  assert.equal((await card(Buffer.concat([png, Buffer.alloc(300 * 1024)]))).status, 413)
  assert.equal((await card(png, 'image/png', newEditKey())).status, 401)
  const before = metaOf(await crawl(`/${handle}`), 'og:image')
  const mine = await readFile(new URL('../public/og/ja.png', import.meta.url))
  assert.equal((await card(mine)).status, 204)
  const served = await call(`/${handle}/card.png`)
  assert.equal(served.headers.get('content-type'), 'image/png')
  assert.ok(Buffer.from(await served.arrayBuffer()).equals(mine))
  assert.notEqual(metaOf(await crawl(`/${handle}`), 'og:image'), before)
})

await step('a wrong edit key cannot read, change or delete', async () => {
  const wrong = newEditKey()
  assert.equal((await call(`/api/pages/${handle}/key`, { key: wrong })).status, 401)
  assert.equal((await send(`/api/pages/${handle}`, 'PUT', { ...page, name: 'Hacked' }, wrong)).status, 401)
  assert.equal((await call(`/api/pages/${handle}`, { method: 'DELETE', key: wrong })).status, 401)
  assert.equal(metaOf(await crawl(`/${handle}`), 'og:title'), 'Pay Rina "Contoh" <b>')
})

await step('the owner can edit, and the old card is dropped', async () => {
  assert.equal((await call(`/api/pages/${handle}/key`, { key })).status, 204)
  const [bca, ...rest] = page.methods
  assert.equal((await send(`/api/pages/${handle}`, 'PUT', { ...page, name: 'Rina Baru', methods: [...rest, bca] })).status, 200)
  assert.equal(metaOf(await crawl(`/${handle}?m=bca1`), 'og:description'), 'BCA. Copy the number in one tap.')
  assert.ok(Buffer.from(await (await call(`/${handle}/card.png`)).arrayBuffer()).equals(png))
})

await step('responses carry the security headers', async () => {
  for (const path of ['/', `/${handle}`, '/api/nope']) {
    const { headers } = await call(path)
    assert.match(headers.get('content-security-policy') ?? '', /default-src 'none'; script-src 'self'/)
    assert.equal(headers.get('x-content-type-options'), 'nosniff')
  }
})

await step('oversized bodies are refused', async () => {
  assert.equal((await send(`/api/pages/${handle}`, 'PUT', { ...page, junk: 'x'.repeat(40_000) })).status, 413)
})

await step('capitals redirect, reserved names and dead links are 404', async () => {
  const response = await call(`/${handle.toUpperCase()}?amount=5`)
  assert.equal(response.status, 301)
  assert.equal(response.headers.get('location'), `/${handle}?amount=5`)
  assert.equal((await call('/bca')).status, 404)
  assert.match(await (await call('/nobody-here-yet', { headers: { 'Accept-Language': 'en' } })).text(), /\?handle=nobody-here-yet/)
})

await step('a report is accepted from the page itself only', async () => {
  const form = { method: 'POST', body: 'reason=scam&details=test', type: 'application/x-www-form-urlencoded' }
  assert.equal((await call(`/${handle}/report`, { ...form, headers: { Origin: 'https://evil.example' } })).status, 403)
  assert.equal((await call(`/${handle}/report`, { ...form, headers: { Origin: origin } })).status, 200)
})

await step('the owner can delete the page', async () => {
  assert.equal((await call(`/api/pages/${handle}`, { method: 'DELETE', key })).status, 204)
  assert.equal((await call(`/${handle}`)).status, 404)
})

await step('writes from one address are limited', async () => {
  const statuses = await Promise.all(Array.from({ length: 30 }, async () => (await send(`/api/pages/${handle}`, 'PUT', {})).status))
  assert.ok(statuses.includes(429), `got ${[...new Set(statuses)].join()}`)
})

console.log(`\n${checks} checks passed`)
