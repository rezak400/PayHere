// Drives the real interface, checks the main flow and takes the screenshots.
// Run `npm run dev` first, then `npm run e2e`. With PRODUCTION=1 it also checks the browser lock on sending data.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, type BrowserContextOptions, type Page } from 'playwright'
import { dictionaries } from '../src/shared/i18n/index.ts'
import { localeCodes } from '../src/shared/locales.ts'
import { qrMatrix, qrPath } from '../src/shared/qr.ts'
import { fakeQris } from '../tests/fixtures.ts'

const origin = process.env.ORIGIN ?? 'http://localhost:5183'
const shots = process.env.SHOTS ?? new URL('../.cloudflare/shots', import.meta.url).pathname
const production = process.env.PRODUCTION === '1'
await mkdir(shots, { recursive: true })

const ok = (text: string) => console.log(`ok  ${text}`)
const browser = await chromium.launch()
const problems: string[] = []
const SECRETS = /1234567890|81200000000|1230000000001|rina|contoh|makan|dinner|150000|150\.000/i

async function open(options: BrowserContextOptions = {}): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'en-US',
    permissions: ['clipboard-read', 'clipboard-write'], ...options,
  })
  const page = await context.newPage()
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`${page.url()} ${message.text()}`) })
  page.on('pageerror', (error) => problems.push(`${page.url()} ${error.message}`))
  // The promise of the app: nothing a person types may leave the page.
  page.on('websocket', (socket) => { if (production) problems.push(`socket ${socket.url()}`) })
  page.on('request', (request) => {
    const url = request.url()
    if (/^(blob|data):/.test(url)) return
    if (!url.startsWith(origin)) problems.push(`outside request ${url}`)
    if (request.method() !== 'GET' || request.postData()) problems.push(`${request.method()} ${url}`)
    if (SECRETS.test(decodeURIComponent(url)) || SECRETS.test(JSON.stringify(request.headers()))) problems.push(`leak ${url}`)
  })
  return page
}
const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `${shots}/${name}.png`, fullPage, animations: 'disabled' })
const top = (page: Page) => page.evaluate(() => { if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); scrollTo({ top: 0, behavior: 'instant' }) })
const noSideScroll = async (page: Page, name: string) => {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  assert.ok(extra <= 0, `${name} scrolls sideways by ${extra}px`)
}

if (origin.startsWith('https:')) {
  const plain = await fetch(origin.replace('https:', 'http:'), { redirect: 'manual' })
  assert.equal(plain.status, 301)
  assert.equal(plain.headers.get('location'), `${origin}/`)
  ok('plain http moves to https')
}

const page = await open()
await page.goto(origin)
await page.evaluate(() => document.fonts.ready)
await noSideScroll(page, 'landing')
await shot(page, 'landing')

await page.click('#save')
assert.equal(await page.textContent('#name-error'), 'Enter your name.')
assert.equal(await page.textContent('#methods-error'), 'Add at least one way to pay you.')
assert.equal(await page.evaluate(() => document.activeElement?.id), 'name')
ok('saving an empty form points at what is missing')

await page.fill('#name', 'Rina Contoh')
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
await page.fill('#method-number', '1234567890')
await page.click('#method-save')
await addAccount('gopay', '+62 812 0000 0000')
await page.click('#method-save')
await page.click('#add-method')
await page.waitForSelector('.option')
await shot(page, 'picker', false)
await page.click('.option[data-provider=qris]')

const matrix = qrMatrix(fakeQris())
const side = matrix.size + 8
const qrPage = await browser.newPage({ viewport: { width: 700, height: 900 } })
await qrPage.setContent(`<body style="margin:0;background:#fff;font:700 40px sans-serif;text-align:center"><p>QRIS WARUNG CONTOH</p><svg width="560" viewBox="-4 -4 ${side} ${side}" shape-rendering="crispEdges"><path d="${qrPath(matrix)}"/></svg>`)
const qrisImage = await qrPage.screenshot({ type: 'jpeg', quality: 70 })
await qrPage.setContent('<body>No code here')
const plainImage = await qrPage.screenshot()
await qrPage.close()
await page.setInputFiles('#method-payload', { name: 'cat.png', mimeType: 'image/png', buffer: plainImage })
await page.waitForFunction(() => document.querySelector('#method-payload-error')?.textContent?.includes('could not find'))
await page.setInputFiles('#method-payload', { name: 'qris.jpg', mimeType: 'image/jpeg', buffer: qrisImage })
await page.waitForSelector('.found')
assert.equal(await page.textContent('.found'), 'Found: WARUNG CONTOH')
await page.click('#method-save')
ok('a QRIS photo is read on the device')

await addAccount('mandiri', '1230000000001')
await page.click('#method-save')
await page.reload()
assert.equal(await page.inputValue('#name'), 'Rina Contoh')
assert.equal(await page.locator('.method-row').count(), 4)
await page.locator('.method-row').nth(3).locator('[data-action=up]').click()
assert.match((await page.locator('.method-row').nth(2).textContent()) ?? '', /Mandiri/)
await noSideScroll(page, 'builder')
await shot(page, 'builder')
ok('an unfinished form survives a reload')

await page.click('#save')
await page.waitForSelector('#chooser')
await page.reload()
await page.waitForSelector('#chooser')
assert.equal(await page.isVisible('#form-screen'), false)
assert.equal(await page.getAttribute('#whatsapp', 'href'), null)
await page.locator('.choice').nth(0).click()
await page.locator('.choice').nth(1).click()
await page.fill('#amount', '150000')
await page.click('[data-occasion=Dinner]')
assert.equal(await page.inputValue('#amount'), '150.000')
assert.equal(await page.textContent('#whatsapp'), 'Share to WhatsApp (2)')
await noSideScroll(page, 'chooser')
await top(page)
await page.waitForTimeout(2900)
await shot(page, 'chooser', false)
await shot(page, 'chooser-full')
const whatsapp = new URL((await page.getAttribute('#whatsapp', 'href')) ?? '')
assert.equal(whatsapp.origin + whatsapp.pathname, 'https://wa.me/')
const text = whatsapp.searchParams.get('text') ?? ''
assert.equal(text, 'Hi, here is how to pay Rina Contoh:\n\n*BCA* (Bank code 014)\n1234567890\nRina Contoh\n\n*GoPay*\n081200000000\nRina Contoh\n\nAmount: Rp150.000\nFor: Dinner')
assert.equal((await page.textContent('.message'))?.trim(), text.replaceAll('*', ''))
await page.click('#copy-text')
assert.equal(await page.evaluate(() => navigator.clipboard.readText()), text)
ok('saved accounts open first, and two taps write the WhatsApp message')

await page.click('#pick-all')
assert.equal(await page.textContent('#whatsapp'), 'Share to WhatsApp (4)')
await page.click('#make-image')
await page.waitForSelector('#image[open]')
await shot(page, 'image-dialog', false)
const [download] = await Promise.all([page.waitForEvent('download'), page.click('#image-download')])
await download.saveAs(`${shots}/image.png`)
const decoded = await page.evaluate(async () => {
  const image = document.querySelector<HTMLImageElement>('#image-preview')
  await image?.decode()
  return image?.naturalWidth
})
assert.equal(decoded, 1080)
await page.click('#image [data-close]')
await page.click('#pick-all')
assert.equal(await page.getAttribute('#whatsapp', 'aria-disabled'), 'true')
ok('the image can be saved')

await page.click('a[href="#edit"]')
await page.waitForSelector('#builder')
await page.fill('#name', 'Rina Contoh Baru')
await page.goBack()
await page.waitForSelector('#chooser')
assert.equal(await page.textContent('.slip-name'), 'Rina Contoh')
await page.click('a[href="#edit"]')
await page.waitForSelector('#builder')
assert.equal(await page.inputValue('#name'), 'Rina Contoh')
await page.fill('#name', 'Rina Contoh Baru')
await shot(page, 'edit')
await page.click('#save')
await page.waitForFunction(() => document.querySelector('.slip-name')?.textContent === 'Rina Contoh Baru')
ok('going back drops an edit, and saving keeps it')

if (production) {
  const before = problems.length
  const outcomes = await page.evaluate(async (home) => {
    const attempt = (send: () => Promise<unknown>) => send().then(() => 'sent', () => 'blocked')
    return [
      await attempt(() => fetch('/')),
      await attempt(() => fetch('https://example.com', { mode: 'no-cors' })),
      await attempt(() => new Promise((resolve, reject) => {
        const request = new XMLHttpRequest()
        request.onload = resolve
        request.onerror = reject
        request.open('POST', home)
        request.send('x')
      })),
    ]
  }, origin)
  assert.deepEqual(outcomes, ['blocked', 'blocked', 'blocked'])
  problems.splice(before)
  ok('the browser refuses to send data, even when a script tries')
}

const state = await page.context().storageState()
await page.click('a[href="#edit"]')
await page.click('[data-open=delete]')
await page.click('#delete-yes')
await page.waitForFunction(() => document.querySelector<HTMLInputElement>('#name')?.value === '' && !location.hash)
assert.equal(await page.evaluate(() => localStorage.length), 0)
ok('deleting removes everything from the browser')

for (const [name, options, path] of [
  ['chooser-dark', { colorScheme: 'dark', storageState: state }, '/'],
  ['chooser-arabic', { locale: 'ar', storageState: state }, '/'],
  ['chooser-desktop', { viewport: { width: 1280, height: 900 }, isMobile: false, deviceScaleFactor: 1, storageState: state }, '/'],
  ['landing-desktop', { viewport: { width: 1280, height: 900 }, isMobile: false, deviceScaleFactor: 1 }, '/'],
  ['privacy', {}, '/privacy'],
  ['terms', {}, '/terms'],
  ['not-found', {}, '/rina'],
] satisfies [string, BrowserContextOptions, string][]) {
  const view = await open(options)
  view.removeAllListeners('request')
  await view.goto(origin + path)
  await view.evaluate(() => document.fonts.ready)
  if (options && 'storageState' in options) {
    await view.locator('.choice').nth(0).click()
    await view.locator('.choice').nth(3).click()
    await view.click('#make-image')
    await view.waitForSelector('#image[open]')
    const [file] = await Promise.all([view.waitForEvent('download'), view.click('#image-download')])
    await file.saveAs(`${shots}/${name}-image.png`)
    await view.click('#image [data-close]')
    await top(view)
  }
  await noSideScroll(view, name)
  await shot(view, name)
  await view.context().close()
}
for (const code of localeCodes) {
  const view = await open({ viewport: { width: 360, height: 740 }, storageState: state })
  await view.goto(`${origin}/?lang=${code}`)
  await view.click('#pick-all')
  await noSideScroll(view, code)
  assert.ok((await view.textContent('.message'))?.startsWith(dictionaries[code].shareGreeting.split('{')[0] ?? ''))
  await view.context().close()
}
ok('all ten languages fit a 360 px phone')

await browser.close()
assert.deepEqual(problems.filter((problem) => !/status of 404/.test(problem)), [])
ok('every request was a plain page load, and none carried a name, number, amount or note')
