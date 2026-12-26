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
/** Older messages may scroll away, but both accounts must stay in view at the end of the story. */
const answerFits = async (page: Page, name: string) => {
  const cut = await page.evaluate(() => {
    const top = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().top ?? NaN
    return top('.wa-chat') - top('.wa-bubble.me')
  })
  assert.ok(cut <= 0, `${name}: the answer is cut off by ${cut}px`)
}
/** The picture that people recolor at the end must be in view. */
const pictureFits = async (page: Page, name: string) => {
  const cut = await page.evaluate(() => {
    const top = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().top ?? NaN
    return top('.wa-chat') - top('.with-picture .picture')
  })
  assert.ok(cut <= 0, `${name}: the picture is cut off by ${cut}px`)
}
/** All four accounts must be in view, or nobody sees that there is a choice. */
const rowsFit = async (page: Page, name: string) => {
  const over = await page.evaluate(() => {
    const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
    return (box('.mini li:last-child')?.bottom ?? NaN) - (box('.mini-share')?.top ?? NaN)
  })
  assert.ok(over <= 1, `${name}: the last account is hidden by ${over}px`)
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
await noSideScroll(page, 'story')

// The story waits for its button, pauses when asked, and jumps to a step.
const beat = () => page.getAttribute('#story-stage', 'data-beat')
const waitForBeat = (name: string) => page.waitForSelector(`#story-stage[data-beat=${name}]`, { timeout: 8000 })
await page.waitForTimeout(1000)
assert.equal(await page.getAttribute('#story-stage', 'data-state'), null)
assert.equal(await page.isVisible('#story-control'), false)
await shot(page, 'story-play', false)
await page.click('#story-play')
assert.equal(await page.isVisible('.wa-dots'), true)
assert.equal(await page.isVisible('.wa-bubble.them'), false)
await waitForBeat('ask')
assert.equal(await page.isVisible('.wa-bubble.them'), true)
assert.equal(await page.isVisible('.wa-dots'), false)
await waitForBeat('reply')
await page.waitForFunction((text) => document.querySelector('.wa-typed')?.textContent === text, dictionaries.en.chatForgot)
await shot(page, 'story-typing', false)
await waitForBeat('erase')
await page.waitForFunction(() => document.querySelector('.wa-typed')?.textContent === '')
await waitForBeat('try-bca')
assert.equal(await page.isVisible('#story-play'), false)
await page.click('#story-control')
assert.equal(await page.textContent('.control-label'), 'Play')
await page.waitForTimeout(2200)
assert.equal(await beat(), 'try-bca')
await page.click('[data-step="1"]')
const ticked = () => page.locator('.mini .picked').evaluateAll((rows) => rows.map((row) => row.getAttribute('data-account')).join())
await waitForBeat('pick-mandiri')
assert.equal(await ticked(), 'bca,gopay,mandiri')
await waitForBeat('drop-gopay')
assert.equal(await ticked(), 'bca,mandiri')
assert.equal(await page.textContent('.count.on'), 'Share to WhatsApp (2)')
await page.click('[data-step="2"]')
assert.equal(await beat(), 'share')
assert.equal(await page.textContent('.story-steps [aria-current]'), '3Tap the WhatsApp button, choose your friend, and send.')
await waitForBeat('thanks')
assert.equal(await page.isVisible('.wa-bubble.them.as-text'), true)
assert.match((await page.textContent('.wa-bubble.me')) ?? '', /1234567890[^]*Mandiri[^]*1230000000001/)
assert.doesNotMatch((await page.textContent('.wa-bubble.me')) ?? '', /GoPay|QRIS/)
await shot(page, 'story', false)
await waitForBeat('sheet')
assert.equal(await page.isVisible('#story-themes'), true)
await waitForBeat('purple')
assert.equal(await page.getAttribute('.mini', 'data-theme'), 'purple')
assert.equal(await page.getAttribute('html', 'data-theme'), 'pink')
await waitForBeat('picture')
await page.waitForTimeout(500)
await shot(page, 'story-picture', false)
assert.equal(await page.isVisible('.with-picture .picture'), true)
assert.match((await page.textContent('.with-picture .caption')) ?? '', /1234567890/)
assert.equal(await page.isVisible('#story-themes'), false)
await waitForBeat('colors')
await pictureFits(page, 'a common phone')
await page.locator('#story-themes .theme[data-theme=blue]').click()
assert.equal(await page.getAttribute('html', 'data-theme'), 'blue')
await page.waitForTimeout(800)
await shot(page, 'story-themes', false)
await page.locator('#story-themes .theme[data-theme=pink]').click()
// Someone who chose with the keyboard must not stop the loop either.
await page.keyboard.press('ArrowRight')
await page.keyboard.press('ArrowLeft')
assert.equal(await page.getAttribute('html', 'data-theme'), 'pink')
await waitForBeat('typing')
assert.equal(await page.textContent('.story-steps [aria-current] .step-number'), '1')
// A finger moves between the steps in a circle, and an upright move only scrolls.
const touch = await page.context().newCDPSession(page)
const swipe = async (selector: string, x: number, y = 0) => {
  const box = await page.locator(selector).boundingBox()
  assert.ok(box)
  const at = (part: number) => [{ x: box.x + box.width / 2 + x * part, y: box.y + box.height / 2 + y * part }]
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(-0.5) })
  for (const part of [-0.25, 0, 0.25, 0.5]) await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(part) })
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}
const step = async () => Number(await page.textContent('.story-steps [aria-current] .step-number'))
for (const [selector, x, expected] of [['#story-stage', -120, 2], ['.story-steps', -120, 3], ['#story-stage', 120, 2], ['#story-stage', 120, 1], ['#story-stage', 120, 4], ['#story-stage', -120, 1]] as const) {
  await swipe(selector, x)
  assert.equal(await step(), expected, `a swipe of ${x}px leads to step ${expected}`)
}
await swipe('#story-stage', 10, -120)
assert.equal(await step(), 1)
ok('the story loops, and a swipe moves between its steps')
await page.click('#story-start')
await page.waitForSelector('#start-screen:not([hidden])')
assert.equal(await page.isVisible('#story-screen'), false)
await page.goBack()
await page.waitForSelector('#story-screen:not([hidden])')
await page.click('#story-start')
await noSideScroll(page, 'start')
await shot(page, 'start')
const still = await open({ viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' })
await still.goto(origin)
await still.click('#story-play')
await still.click('[data-step="0"]')
await still.evaluate(() => { document.querySelector<HTMLElement>('[data-step="2"]')?.click() })
await still.waitForSelector('#story-stage[data-beat=thanks]')
await answerFits(still, 'a 320 px phone')
await rowsFit(still, 'a 320 px phone')
await shot(still, 'story-320', false)
await still.locator('#story-themes .theme[data-theme=pink]').evaluate((label) => { label.querySelector('input')?.dispatchEvent(new Event('change', { bubbles: true })) })
await still.waitForSelector('#story-stage[data-beat=colors]')
await pictureFits(still, 'a 320 px phone')
await still.setViewportSize({ width: 390, height: 797 })
await pictureFits(still, 'a 390 by 797 phone')
await still.context().close()
ok('the story shows the use case first, and fits a small phone without motion')

// The first step after it: a bank, a number and a name, and the message is ready.
await page.click('#start-screen [data-provider=bca]')
await page.click('#method-save')
assert.equal(await page.textContent('#method-number-error'), 'Enter the number.')
assert.equal(await page.textContent('#method-holder-error'), 'Enter the name on the account.')
await page.fill('#method-number', '123')
await page.fill('#method-holder', 'Rina Contoh')
await page.click('#method-save')
assert.equal(await page.textContent('#method-number-error'), 'BCA numbers have 10 digits.')
assert.match((await page.textContent('#method-form .promise')) ?? '', /Nothing is sent to us\. We never ask for a PIN/)
await shot(page, 'first-account', false)

// Typing: the form groups and counts the digits, drops letters, ignores one digit too many, and moves on when the number is complete.
const numberHint = (target: Page) => target.textContent('#method-number-hint')
await page.fill('#method-number', '')
await page.fill('#method-holder', '')
assert.equal(await numberHint(page), 'BCA numbers have 10 digits.')
await page.focus('#method-number')
await page.keyboard.type('12a34-567')
assert.equal(await page.inputValue('#method-number'), '1234 567')
assert.match((await numberHint(page)) ?? '', /^7\/10 /)
await page.keyboard.type('890')
assert.equal(await page.evaluate(() => document.activeElement?.id), 'method-holder')
await page.focus('#method-number')
await page.keyboard.press('End')
await page.keyboard.type('5')
assert.equal(await page.inputValue('#method-number'), '1234 5678 90')
await page.evaluate(() => { document.querySelector<HTMLInputElement>('#method-number')?.setSelectionRange(4, 4) })
await page.keyboard.press('Backspace')
await page.keyboard.type('4')
assert.equal(await page.inputValue('#method-number'), '1234 5678 90')
assert.equal(await page.evaluate(() => document.querySelector<HTMLInputElement>('#method-number')?.selectionStart), 4)
// A long pasted number stays whole and gets a message. Cutting it would hide the mistake.
await page.fill('#method-number', '12345678901234')
assert.equal(await page.inputValue('#method-number'), '1234 5678 9012 34')
assert.equal(await page.textContent('#method-number-error'), 'BCA numbers have 10 digits.')
await page.fill('#method-number', '')
await page.focus('#method-number')
await page.keyboard.insertText('BCA (014) 1234567890')
assert.equal(await page.inputValue('#method-number'), '1234 5678 90', 'a keyboard suggestion is read like a paste')
await page.fill('#method-number', '')
await page.evaluate(() => navigator.clipboard.writeText('BCA (014)\n1234567890\nRina Contoh'))
await page.click('#number-paste')
await page.waitForFunction(() => document.querySelector<HTMLInputElement>('#method-number')?.value === '1234 5678 90')
await page.fill('#method-holder', '12345')
await page.click('#method-save')
assert.equal(await page.textContent('#method-holder-error'), 'Enter the name on the account.')
await page.fill('#method-holder', 'Rina Contoh')
ok('the number field groups, counts, pastes and names mistakes')

await page.click('#method-save')
await page.waitForSelector('#chooser')
assert.equal(await page.textContent('.slip-name'), 'Rina Contoh')
assert.equal(await page.textContent('#whatsapp'), 'Share to WhatsApp (1)')
assert.match((await page.getAttribute('#whatsapp', 'href')) ?? '', /1234567890/)
await shot(page, 'first-ready', false)
ok('the first account is ready to send after one form')

const addAccount = async (search: string, number: string) => {
  await page.click('#add-account')
  await page.fill('#provider-search', search)
  await page.keyboard.press('Enter')
  await page.fill('#method-number', number)
  assert.equal(await page.inputValue('#method-holder'), 'Rina Contoh')
}
await page.fill('#amount', '25000')
await addAccount('bca', '1234567890')
await page.click('#method-save')
assert.equal(await page.textContent('#method-number-error'), dictionaries.en.duplicate)
await page.click('#picker-back')
const gap = await page.evaluate(() => innerHeight - (document.querySelector('#provider-search')?.getBoundingClientRect().bottom ?? 0))
assert.ok(gap >= 0 && gap < 40, `the search sits ${gap}px above the bottom of the screen`)
await page.keyboard.press('Escape')
// Most SeaBank numbers have 12 digits, but no bank rule says so. The form asks once instead of refusing.
await addAccount('seabank', '90120000000')
await page.click('#method-save')
assert.match((await numberHint(page)) ?? '', /12 digits/)
assert.equal(await page.textContent('#method-save'), dictionaries.en.numberSure)
await page.click('#method-save')
assert.equal(await page.evaluate(() => document.querySelector<HTMLDialogElement>('#picker')?.open), true, 'a double tap must not confirm the number')
await page.keyboard.press('Escape')
await addAccount('gopay', '021')
assert.equal(await page.textContent('#method-number-error'), dictionaries.en.phoneInvalid)
await page.fill('#method-number', '+62 812 0000 0000')
assert.equal(await page.inputValue('#method-number'), '0812 0000 0000')
await page.click('#method-save')
ok('duplicates, unusual lengths and wrong phone numbers are caught')
assert.equal(await page.textContent('#whatsapp'), 'Share to WhatsApp (2)')
assert.equal(await page.inputValue('#amount'), '25.000')
await page.click('#add-account')
await page.waitForSelector('#picker .option')
await shot(page, 'picker', false)
await page.click('#picker .option[data-provider=qris]')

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
await page.click('a[href="#edit"]')
await page.waitForSelector('#builder')
await page.locator('.method-row').nth(3).locator('[data-action=up]').click()
assert.match((await page.locator('.method-row').nth(2).textContent()) ?? '', /Mandiri/)
await noSideScroll(page, 'edit')
await shot(page, 'edit')
await page.click('#save')
await page.waitForSelector('#chooser')
await page.reload()
await page.waitForSelector('#chooser')
assert.equal(await page.isVisible('#story-screen'), false)
assert.equal(await page.locator('.choices .choice').count(), 4)
assert.equal(await page.getAttribute('#whatsapp', 'href'), null)
await page.locator('.choices .choice').nth(0).click()
await page.locator('.choices .choice').nth(1).click()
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
/** The color of the desk in the open image, and how many colors its first logo has. */
const imageLook = () => page.evaluate(async () => {
  const image = document.querySelector<HTMLImageElement>('#image-preview')
  await image?.decode()
  const canvas = Object.assign(document.createElement('canvas'), { width: 1080, height: image?.naturalHeight ?? 0 })
  const ctx = canvas.getContext('2d')
  if (!ctx || !image) throw new Error('No image')
  ctx.drawImage(image, 0, 0)
  const hex = (x: number, y: number) => `#${[...ctx.getImageData(x, y, 1, 1).data.slice(0, 3)].map((part) => part.toString(16).padStart(2, '0')).join('')}`
  return { desk: hex(5, 5), head: hex(70, 100), logoCorner: hex(130, 540) }
})
for (const [theme, desk, accent] of [['green', '#cfeac2', '#14663a'], ['night', '#10132b', '#3a4bf0'], ['pink', '#f8d3d7', '#2536d9']] as const) {
  const before = await page.getAttribute('#image-preview', 'src')
  await page.check(`[name=image-theme][value=${theme}]`, { force: true })
  await page.waitForFunction((old) => document.querySelector('#image-preview')?.getAttribute('src') !== old, before)
  assert.deepEqual(await imageLook(), { desk, head: accent, logoCorner: '#ffffff' })
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), `rgb(${[1, 3, 5].map((at) => parseInt(desk.slice(at, at + 2), 16)).join(', ')})`)
  await shot(page, `image-${theme}`, false)
}
ok('one theme colors the app and the image')

// This browser has no share sheet, so the test stands in for it and keeps what the app hands over.
await page.evaluate(() => {
  const shared: { files: string[]; text: string | null; title: string | null }[] = []
  Object.assign(window, { shared })
  Object.assign(navigator, {
    canShare: () => true,
    share: async ({ files = [], text, title }: ShareData) => { shared.push({ files: files.map((file) => file.type), text: text ?? null, title: title ?? null }) },
  })
})
const both = `Hi, here is how to pay Rina Contoh:\n\n*BCA* (Bank code 014)\n1234567890\nRina Contoh`
const lastShare = () => page.evaluate(() => (window as unknown as { shared: { files: string[]; text: string | null; title: string | null }[] }).shared.at(-1))
const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
await page.check('[name=image-theme][value=green]', { force: true })
await page.waitForSelector('#image-share:not([hidden])')
await shot(page, 'image-share', false)
await page.evaluate(() => navigator.clipboard.writeText('before'))
await page.click('#image-share')
await page.waitForFunction(() => document.querySelector('#announce')?.textContent === 'Copied')
const withText = await lastShare()
assert.deepEqual([withText?.files, withText?.title], [['image/png'], null])
const caption = withText?.text ?? ''
assert.ok(caption.startsWith(both), caption)
assert.match(caption, /Scan the QR code in the image\.[^]*Amount: Rp150\.000\nFor: Dinner$/)
assert.equal(await clipboard(), caption)
await page.click('#image .with-text')
await page.evaluate(() => navigator.clipboard.writeText('before'))
await page.click('#image-share')
assert.deepEqual(await lastShare(), { files: ['image/png'], text: null, title: null })
await Promise.all([page.waitForEvent('download'), page.click('#image-download')])
assert.equal(await clipboard(), 'before')
await page.click('#image .with-text')
await Promise.all([page.waitForEvent('download'), page.click('#image-download')])
await page.waitForFunction((text) => navigator.clipboard.readText().then((copied) => copied === text), caption)
await page.check('[name=image-theme][value=pink]', { force: true })
ok('the image goes with the WhatsApp text, or alone')
// Closing right after a color tap: the picture still being drawn must not open the sheet again.
// The browser may take seconds to export it, so the test waits for the export itself.
await page.evaluate(() => {
  const toBlob = HTMLCanvasElement.prototype.toBlob
  HTMLCanvasElement.prototype.toBlob = function (done, ...rest) {
    toBlob.call(this, (blob) => { done(blob); setTimeout(() => { document.documentElement.dataset.drawn = 'yes' }, 100) }, ...rest)
  }
  document.querySelector<HTMLInputElement>('[name=image-theme][value=green]')?.click()
  document.querySelector<HTMLElement>('#image [data-close]')?.click()
})
await page.waitForSelector('html[data-drawn]')
assert.equal(await page.evaluate(() => document.querySelector<HTMLDialogElement>('#image')?.open), false)
await page.evaluate(() => document.querySelector<HTMLInputElement>('[name=image-theme][value=pink]')?.click())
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
await page.fill('#name', '')
await page.click('#save')
assert.equal(await page.textContent('#name-error'), 'Enter your name.')
await page.fill('#name', 'Rina Contoh Baru')
await page.click('#save')
await page.waitForFunction(() => document.querySelector('.slip-name')?.textContent === 'Rina Contoh Baru')
ok('going back drops an edit, and saving keeps it')

await page.click('[data-open=theme]')
await page.check('[name=theme][value=purple]', { force: true })
await shot(page, 'theme-dialog', false)
await page.click('#theme [data-close]')
await page.goto(`${origin}/privacy`)
assert.equal(await page.getAttribute('html', 'data-theme'), 'purple')
assert.equal(await page.getAttribute('meta[name=theme-color]', 'content'), '#e5d5fa')
await page.goto(origin)
ok('the theme is remembered on every page')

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
/** Without a chosen theme, the app follows the device. */
const darkState = { ...state, origins: state.origins.map((site) => ({ ...site, localStorage: site.localStorage.filter(({ name }) => name !== 'pay:theme') })) }
await page.click('a[href="#edit"]')
await page.click('[data-open=delete]')
await page.click('#delete-yes')
await page.waitForSelector('#story-screen:not([hidden])')
assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['pay:theme'])
ok('deleting removes every account from the browser')

await page.click('#story-start')
await page.click('#start-more')
await page.click('#picker .option[data-provider=kofi]')
await page.fill('#method-url', 'ko-fi.com/rina')
await page.click('#method-save')
assert.equal(await page.textContent('#method-holder-error'), 'Enter your name.')
await page.fill('#method-holder', 'Rina Contoh')
await page.click('#method-save')
await page.waitForSelector('#chooser')
assert.equal(await page.textContent('.slip-name'), 'Rina Contoh')
ok('a payment link can be the first account too')

for (const [name, options, path] of [
  ['landing-dark', { colorScheme: 'dark' }, '/'],
  ['chooser-dark', { colorScheme: 'dark', storageState: darkState }, '/'],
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
  if (name.endsWith('dark')) assert.equal(await view.getAttribute('html', 'data-theme'), 'night')
  if (options && 'storageState' in options) {
    await view.locator('.choices .choice').nth(0).click()
    await view.locator('.choices .choice').nth(3).click()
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
await Promise.all(localeCodes.map(async (code) => {
  const fresh = await open({ viewport: { width: 360, height: 740 }, reducedMotion: 'reduce' })
  await fresh.goto(`${origin}/?lang=${code}`)
  await fresh.evaluate(() => { document.querySelector<HTMLElement>('[data-step="2"]')?.click() })
  await fresh.waitForSelector('#story-stage[data-beat=thanks]')
  await noSideScroll(fresh, `${code} story`)
  const wide = await fresh.evaluate((text) => {
    const box = document.querySelector<HTMLElement>('.wa-typed')
    if (!box) return NaN
    box.textContent = text
    return box.scrollWidth - box.clientWidth
  }, dictionaries[code].chatForgot)
  assert.ok(wide <= 0, `${code}: the typed answer is ${wide}px too wide`)
  await answerFits(fresh, code)
  await rowsFit(fresh, code)
  await shot(fresh, `story-${code}`, false)
  await fresh.context().close()
}))
for (const code of localeCodes) {
  const view = await open({ viewport: { width: 360, height: 740 }, storageState: state })
  await view.goto(`${origin}/?lang=${code}`)
  await view.click('#pick-all')
  await noSideScroll(view, code)
  await view.click('[data-open=theme]')
  await noSideScroll(view, `${code} themes`)
  await view.click('#theme [data-close]')
  assert.ok((await view.textContent('.message'))?.startsWith(dictionaries[code].shareGreeting.split('{')[0] ?? ''))
  await view.context().close()
}
ok('all ten languages fit a 360 px phone')

await browser.close()
assert.deepEqual(problems.filter((problem) => !/status of 404/.test(problem)), [])
ok('every request was a plain page load, and none carried a name, number, amount or note')
