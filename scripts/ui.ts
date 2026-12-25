// Drives the real interface at phone width, checks the main flow and takes the screenshots.
// Run `npm run dev` first, then `npm run e2e:ui`.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, type BrowserContextOptions, type Page } from 'playwright'
import { qrMatrix, qrPath } from '../src/shared/qr.ts'
import { fakeQris } from '../tests/fixtures.ts'

const origin = process.env.ORIGIN ?? 'http://localhost:5183'
const shots = process.env.SHOTS ?? new URL('../.cloudflare/shots', import.meta.url).pathname
const handle = `rina-${Date.now().toString(36).slice(-5)}`
await mkdir(shots, { recursive: true })

const browser = await chromium.launch()
const problems: string[] = []

async function open(options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-US',
    permissions: ['clipboard-read', 'clipboard-write'],
    extraHTTPHeaders: { 'CF-Connecting-IP': `198.51.100.${Math.floor(Math.random() * 250)}` },
    ...options,
  })
  const page = await context.newPage()
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`${page.url()} ${message.text()}`) })
  page.on('pageerror', (error) => problems.push(`${page.url()} ${error.message}`))
  page.on('request', (request) => { if (!/^(blob|data):/.test(request.url()) && !request.url().startsWith(origin)) problems.push(`outside request: ${request.url()}`) })
  return page
}
const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `${shots}/${name}.png`, fullPage, animations: 'disabled' })
const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText())
const noSideScroll = async (page: Page, name: string) => {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  assert.ok(extra <= 0, `${name} scrolls sideways by ${extra}px`)
}
const ok = (text: string) => console.log(`ok  ${text}`)

const page = await open()
await page.goto(origin)
await page.evaluate(() => document.fonts.ready)
await noSideScroll(page, 'landing')
await shot(page, 'landing')

await page.click('#publish')
assert.equal(await page.textContent('#name-error'), 'Enter your name.')
assert.equal(await page.textContent('#methods-error'), 'Add at least one way to pay you.')
assert.equal(await page.evaluate(() => document.activeElement?.id), 'name')
ok('publishing an empty slip points at what is missing')

await page.fill('#name', 'Rina Contoh')
assert.equal(await page.inputValue('#handle'), 'rina-contoh')
await page.fill('#handle', handle)
await page.waitForSelector('#handle-status[data-state=free]')
ok('the link is suggested from the name and checked live')

const addAccount = async (search: string, number: string) => {
  await page.click('#add-method')
  await page.fill('#provider-search', search)
  await page.keyboard.press('Enter')
  await page.fill('#method-number', number)
}
await addAccount('014', '123')
await page.click('#method-save')
assert.equal(await page.textContent('#method-number-error'), 'BCA numbers have 10 digits.')
assert.equal(await page.inputValue('#method-holder'), 'Rina Contoh')
await shot(page, 'builder-error', false)
await page.fill('#method-number', '1234567890')
await page.click('#method-save')
await addAccount('gopay', '+62 812 0000 0000')
await page.click('#method-save')
await page.click('#add-method')
await page.waitForSelector('.option')
await shot(page, 'picker', false)
await page.click('.option[data-provider=qris]')

const payload = fakeQris()
const matrix = qrMatrix(payload)
const side = matrix.size + 8
const qrPage = await browser.newPage({ viewport: { width: 700, height: 900 } })
await qrPage.setContent(`<body style="margin:0;background:#fff;font:700 40px sans-serif;text-align:center"><p>QRIS WARUNG CONTOH</p><svg width="560" viewBox="-4 -4 ${side} ${side}" shape-rendering="crispEdges"><path d="${qrPath(matrix)}"/></svg>`)
const qrisImage = await qrPage.screenshot({ type: 'jpeg', quality: 70 })
await qrPage.setContent('<body>No code here')
const plainImage = await qrPage.screenshot()
await qrPage.close()

const uploads: string[] = []
page.on('request', (request) => { if (request.method() !== 'GET') uploads.push(`${request.method()} ${new URL(request.url()).pathname}`) })
await page.setInputFiles('#method-payload', { name: 'cat.png', mimeType: 'image/png', buffer: plainImage })
await page.waitForFunction(() => document.querySelector('#method-payload-error')?.textContent?.includes('could not find'))
await page.setInputFiles('#method-payload', { name: 'qris.jpg', mimeType: 'image/jpeg', buffer: qrisImage })
await page.waitForSelector('.found')
assert.equal(await page.textContent('.found'), 'Found: WARUNG CONTOH')
assert.deepEqual(uploads, [])
await shot(page, 'qris-upload', false)
await page.click('#method-save')
ok('a QRIS photo is read on the device and nothing is uploaded')

await addAccount('mandiri', '1230000000001')
await page.click('#method-save')
assert.equal(await page.locator('.method-row').count(), 4)

await page.reload()
assert.equal(await page.inputValue('#name'), 'Rina Contoh')
assert.equal(await page.locator('.method-row').count(), 4)
ok('the draft survives a reload')

await page.locator('.method-row').nth(3).locator('[data-action=up]').click()
assert.match((await page.locator('.method-row').nth(2).textContent()) ?? '', /Mandiri/)
await noSideScroll(page, 'builder')
await shot(page, 'builder')

await page.click('#publish')
await page.waitForURL(`${origin}/${handle}#pick`)
await page.waitForSelector('#owner:not([hidden])')
assert.deepEqual(uploads, ['POST /api/pages', `PUT /api/pages/${handle}/card`])
await page.click('#owner-copy')
const editLink = await clipboard(page)
assert.match(editLink, new RegExp(`^${origin}/${handle}/edit#k=[\\w-]{43}$`))
ok('publishing shows the edit link once and takes the key out of the address bar')
await shot(page, 'published')

await page.goto(origin)
await page.waitForSelector('#mine:not([hidden])')
await shot(page, 'landing-owner', false)
await page.click('.mine-main')
await page.waitForSelector('#chooser')
assert.equal(await page.locator('#owner').isVisible(), false)
assert.equal(await page.getAttribute('#whatsapp', 'href'), null)
await page.locator('.choice').nth(0).click()
await page.locator('.choice').nth(1).click()
await page.fill('#amount', '150000')
await page.click('[data-occasion=Dinner]')
assert.equal(await page.inputValue('#amount'), '150.000')
assert.equal(await page.textContent('#whatsapp'), 'Share to WhatsApp (2)')
await noSideScroll(page, 'chooser')
await page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); scrollTo({ top: 0, behavior: 'instant' }) })
await shot(page, 'chooser', false)
const whatsapp = new URL((await page.getAttribute('#whatsapp', 'href')) ?? '')
assert.equal(whatsapp.origin + whatsapp.pathname, 'https://wa.me/')
const text = whatsapp.searchParams.get('text') ?? ''
const link = text.split('\n').at(-1) ?? ''
assert.match(link, new RegExp(`^${origin}/${handle}\\?m=\\w{4},\\w{4}&amount=150000&for=Dinner$`))
assert.equal(text, `Hi, here is how to pay Rina Contoh:

*BCA* (Bank code 014)
1234567890
Rina Contoh

*GoPay*
081200000000
Rina Contoh

Amount: Rp150.000
For: Dinner

${link}`)
await page.click('#copy-text')
assert.equal(await clipboard(page), text)
ok('two taps out of four accounts make the WhatsApp message')

await page.click('#pick-all')
assert.equal(await page.textContent('#whatsapp'), 'Share to WhatsApp (4)')
await page.click('#pick-all')
assert.equal(await page.getAttribute('#whatsapp', 'aria-disabled'), 'true')
await page.locator('.choice').nth(0).click()
await page.click('#more')
await page.waitForSelector('#share[open]')
await shot(page, 'share', false)
await page.click('[data-image=story]')
await page.waitForSelector('#image[open]')
const storySize = await page.evaluate(async () => {
  const image = document.querySelector<HTMLImageElement>('#image-preview')
  await image?.decode()
  return [image?.naturalWidth, image?.naturalHeight]
})
assert.deepEqual(storySize, [1080, 1920])
const saveImage = async (target: Page, name: string) => {
  const [download] = await Promise.all([target.waitForEvent('download'), target.click('#image-download')])
  await download.saveAs(`${shots}/${name}.png`)
}
await saveImage(page, 'story')
await page.click('#image [data-close]')
await page.click('[data-image=qr]')
await page.waitForSelector('#image[open]')
await saveImage(page, 'page-qr')
ok('the share sheet makes a 1080x1920 story and a QR image')

await writeFile(`${shots}/og-card.png`, Buffer.from(await (await fetch(`${origin}/${handle}/card.png`)).arrayBuffer()))

const payer = await open()
await payer.goto(link)
assert.equal(await payer.locator('.line').count(), 2)
// A tap on the digits themselves lands on the button that covers the row.
await payer.locator('.line .digits').first().click({ force: true })
assert.equal(await clipboard(payer), '1234567890')
await payer.locator('.copy.done').waitFor()
await payer.locator('[data-copy="150000"]').click()
assert.equal(await clipboard(payer), '150000')
await noSideScroll(payer, 'pay page')
await payer.waitForTimeout(2800)
await shot(payer, 'pay-request')
await payer.getByRole('link', { name: 'Show all accounts' }).click()
await payer.waitForFunction(() => document.querySelectorAll('.line').length === 4)
await payer.locator('[data-save-qris]').click()
await payer.waitForSelector('#image[open]')
await saveImage(payer, 'qris-saved')
await payer.click('#image [data-close]')
ok('a payer sees the chosen accounts, copies digits only and saves the QRIS')
await shot(payer, 'pay-light')
await payer.getByRole('link', { name: 'Share', exact: true }).click()
await payer.waitForSelector('#chooser')
assert.equal(await payer.textContent('#whatsapp'), 'Share to WhatsApp (4)')
assert.equal(await payer.locator('#owner-links').isVisible(), false)
await payer.goBack()
await payer.waitForSelector('#payer:not([hidden])')
ok('a visitor can pass the page on, and back returns to it')

for (const [name, options, path] of [
  ['pay-dark', { colorScheme: 'dark' }, `/${handle}`],
  ['chooser-dark', { colorScheme: 'dark' }, `/${handle}#pick`],
  ['pay-arabic', { locale: 'ar' }, `/${handle}?amount=150000&for=%D8%B9%D8%B4%D8%A7%D8%A1`],
  ['chooser-arabic', { locale: 'ar' }, `/${handle}#pick`],
  ['pay-indonesian', { locale: 'id-ID' }, `/${handle}`],
  ['landing-arabic', { locale: 'ar' }, '/'],
  ['landing-indonesian', { locale: 'id-ID' }, '/'],
  ['landing-dark', { colorScheme: 'dark' }, '/'],
  ['landing-desktop', { viewport: { width: 1280, height: 900 }, isMobile: false, deviceScaleFactor: 1 }, '/'],
  ['landing-360', { viewport: { width: 360, height: 740 }, locale: 'ja' }, '/'],
  ['chooser-360', { viewport: { width: 360, height: 740 }, locale: 'jv' }, `/${handle}#pick`],
  ['not-found', {}, '/nobody-here-yet'],
  ['privacy', {}, '/privacy'],
  ['terms', {}, '/terms'],
  ['terms-arabic', { locale: 'ar' }, '/terms'],
  ['report', {}, `/${handle}/report`],
] satisfies [string, BrowserContextOptions, string][]) {
  const view = await open(options)
  await view.goto(origin + path)
  await view.evaluate(() => document.fonts.ready)
  await noSideScroll(view, name)
  await shot(view, name)
  await view.context().close()
}
ok('no sideways scroll in Indonesian, English, Arabic, Japanese or Javanese')

const editor = await open()
await editor.goto(`${origin}/${handle}/edit`)
await editor.waitForSelector('#locked:not([hidden])')
await editor.fill('#edit-link', `${origin}/${handle}/edit#k=${'A'.repeat(43)}`)
await editor.click('#unlock button')
await editor.waitForFunction(() => document.querySelector('#unlock-error')?.textContent)
assert.equal(await editor.textContent('#unlock-error'), 'That edit link does not match this page.')
await editor.fill('#edit-link', editLink)
await editor.click('#unlock button')
await editor.waitForSelector('#workbench:not([hidden])')
assert.equal(editor.url(), `${origin}/${handle}/edit`)
await editor.fill('#name', 'Rina Contoh Baru')
await editor.click('#publish')
await editor.waitForFunction(() => document.querySelector('#announce')?.textContent === 'Changes saved')
await shot(editor, 'edit')
await editor.goto(link)
assert.equal(await editor.locator('.choice :checked').count(), 2)
ok('an edit link unlocks the page, and shared links still pick the same accounts after an edit')

await editor.goto(`${origin}/${handle}/edit`)
await editor.click('[data-open=delete]')
await editor.click('#delete-yes')
await editor.waitForURL(`${origin}/`)
assert.equal((await fetch(`${origin}/${handle}`)).status, 404)
ok('the owner can delete the page')

await browser.close()
// The browser logs the refused key and the missing page as errors. The script asks for both on purpose.
const unexpected = problems.filter((problem) => !/status of (401|404)/.test(problem))
assert.deepEqual(unexpected, [])
ok('no console errors and no requests to other sites')
