// Taps through the main flow on phones, a tablet and desktops, in the Safari and Chrome engines.
// Run `npm run dev` first, then `npm run e2e:devices`. Set ORIGIN to test another address.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, devices, webkit, type BrowserContextOptions, type Page } from 'playwright'

const origin = process.env.ORIGIN ?? 'http://localhost:5183'
const shots = process.env.SHOTS ?? new URL('../.cloudflare/shots/devices', import.meta.url).pathname
await mkdir(shots, { recursive: true })

const targets: Record<string, BrowserContextOptions & { engine: 'chromium' | 'webkit' }> = {
  'iphone-se-320': { ...devices['iPhone SE'], engine: 'webkit' },
  'iphone-15-pro': { ...devices['iPhone 15 Pro'], engine: 'webkit' },
  'iphone-15-pro-landscape': { ...devices['iPhone 15 Pro landscape'], engine: 'webkit' },
  'galaxy-s24': { ...devices['Galaxy S24'], engine: 'chromium' },
  'pixel-7': { ...devices['Pixel 7'], engine: 'chromium' },
  'ipad-mini': { ...devices['iPad Mini'], engine: 'webkit' },
  'desktop-safari': { ...devices['Desktop Safari'], engine: 'webkit' },
  'desktop-chrome': { viewport: { width: 1440, height: 900 }, engine: 'chromium' },
}

/** Layout faults a person would notice, measured on the page as it is now. */
const layoutFaults = (page: Page, touch: boolean): Promise<string[]> => page.evaluate((isTouch) => {
  const faults: string[] = []
  const root = document.querySelector('dialog[open]') ?? document.body
  const name = (element: Element) => `${element.tagName.toLowerCase()}#${element.id}.${element.className} "${element.textContent?.trim().slice(0, 24)}"`
  for (const element of root.querySelectorAll('.brand, .lang summary, .option bdi')) {
    const range = document.createRange()
    range.selectNodeContents(element)
    const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.bottom / 12)))
    if (element.matches('.option bdi') ? lines.size > (element.textContent ?? '').split(/[\s-]/).length : element.getBoundingClientRect().height > 50) faults.push(`${name(element)} breaks inside a word or wraps`)
  }
  const sideways = document.documentElement.scrollWidth - document.documentElement.clientWidth
  if (sideways > 0) faults.push(`page scrolls sideways by ${sideways}px`)
  for (const element of root.querySelectorAll<HTMLElement>('button, a[href], input, select, summary, h1, h2, label.choice, label.drop')) {
    const box = element.getBoundingClientRect()
    if (!box.width || !element.checkVisibility({ opacityProperty: true }) || element.closest('.skip, .visually-hidden')) continue
    if (box.left < -1 || box.right > innerWidth + 1) faults.push(`${name(element)} is cut off at the side`)
    if (element.scrollWidth > element.clientWidth + 1 && element.matches('.button, .chip, .tile')) faults.push(`${name(element)} text overflows`)
    if (!isTouch) continue
    // iOS zooms the page when a focused field has text under 16px.
    if (element.matches('input:not([type=checkbox], [type=radio], [type=file]), select') && parseFloat(getComputedStyle(element).fontSize) < 16) faults.push(`${name(element)} makes iOS zoom in`)
    if (element.matches('button, a[href], select, summary') && !element.closest('p') && (box.height < 40 || box.width < 36)) faults.push(`${name(element)} is only ${Math.round(box.width)}x${Math.round(box.height)}`)
  }
  return faults
}, touch)

async function run(device: string): Promise<void> {
  const target = targets[device]
  assert.ok(target)
  const { engine, defaultBrowserType: _, ...options } = target as typeof target & { defaultBrowserType?: string }
  const browser = await { chromium, webkit }[engine].launch()
  const touch = options.hasTouch === true
  const problems: string[] = []
  const context = await browser.newContext({
    ...options, locale: 'id-ID',
    extraHTTPHeaders: { 'CF-Connecting-IP': `203.0.113.${Object.keys(targets).indexOf(device) + 1}` },
  })
  try {
    // WhatsApp itself is replaced, so the check sees exactly what it would receive.
    await context.route(/^https:\/\/wa\.me\//, (route) => route.fulfill({ contentType: 'text/html', body: 'WhatsApp' }))
    const page = await context.newPage()
    page.setDefaultTimeout(15_000)
    // No engine here has an on-screen keyboard, so this reports one the way iOS and Android do.
    await page.addInitScript(() => {
      let open = false
      const view = Object.assign(new EventTarget(), { height: innerHeight, offsetTop: 0, scale: 1 })
      Object.defineProperty(window, 'visualViewport', { value: view })
      addEventListener('keyboard', () => {
        open = !open
        view.height = open ? Math.round(innerHeight * 0.52) : innerHeight
        view.dispatchEvent(new Event('resize'))
      })
    })
    const toggleKeyboard = () => page.evaluate(() => { dispatchEvent(new Event('keyboard')) })
    page.on('pageerror', (error) => problems.push(error.message))
    const press = (selector: string) => (touch ? page.locator(selector).first().tap() : page.locator(selector).first().click())
    const check = async (screen: string) => {
      await page.waitForTimeout(260)
      problems.push(...(await layoutFaults(page, touch)).map((fault) => `${screen}: ${fault}`))
      await page.screenshot({ path: `${shots}/${device}-${screen}.png`, animations: 'disabled' })
    }

    const handle = `uji-${device.replace(/[^a-z0-9]/g, '').slice(0, 14)}-${Date.now().toString(36).slice(-5)}`
    await page.goto(origin)
    await page.evaluate(() => document.fonts.ready)
    await check('landing')
    await page.fill('#name', 'Rina Contoh')
    await page.fill('#handle', handle)
    for (const [provider, number] of [['bca', '1234567890'], ['gopay', '081200000000'], ['mandiri', '1230000000001']]) {
      await press('#add-method')
      if (provider === 'bca') await check('picker')
      await press(`.option[data-provider=${provider}]`)
      await page.fill('#method-number', number ?? '')
      if (provider === 'bca' && touch) {
        await toggleKeyboard()
        await check('keyboard')
        const { sheet, save, visible } = await page.evaluate(() => {
          document.querySelector('#method-save')?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
          const box = (selector: string) => document.querySelector(selector)?.getBoundingClientRect()
          return { sheet: box('#picker')?.top ?? -1, save: box('#method-save')?.bottom ?? Infinity, visible: window.visualViewport?.height ?? 0 }
        })
        const { height } = page.viewportSize() ?? { height: 0 }
        assert.ok(visible < height * 0.6, 'the simulated keyboard did not open')
        if (sheet < 0 || save > visible) problems.push(`keyboard: the form ends at ${save}px but only ${visible}px is visible`)
        await toggleKeyboard()
      }
      await press('#method-save')
    }
    assert.equal(await page.locator('.method-row').count(), 3)
    await check('builder')
    await press('#publish')
    await page.waitForSelector('#chooser')

    await press('.choice:has(input)')
    await page.locator('.choice').nth(1)[touch ? 'tap' : 'click']()
    await page.fill('#amount', '150000')
    await page.fill('#note', 'Makan malam')
    await check('chooser')
    // The last thing on the page must clear the bar that stays at the bottom.
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }))
    const hidden = await page.evaluate(() => {
      const bar = document.querySelector('.share-bar')?.getBoundingClientRect().top ?? 0
      return [...document.querySelectorAll('.foot a, .chip')].filter((element) => element.getBoundingClientRect().bottom > bar + 1).length
    })
    if (hidden) problems.push(`chooser: ${hidden} controls stay behind the share bar`)

    const popup = context.waitForEvent('page')
    await press('#whatsapp')
    const whatsapp = await popup
    await whatsapp.waitForURL(/^https:\/\/wa\.me\//)
    const text = new URL(whatsapp.url()).searchParams.get('text') ?? ''
    const link = text.split('\n').at(-1) ?? ''
    assert.equal(text, `Halo, ini rekening Rina Contoh:\n\n*BCA* (Kode bank 014)\n1234567890\nRina Contoh\n\n*GoPay*\n081200000000\nRina Contoh\n\nJumlah: Rp150.000\nUntuk: Makan malam\n\n${link}`)
    assert.ok(link.startsWith(`${origin}/${handle}?m=`))
    await whatsapp.close()

    await press('#copy-text')
    await page.waitForSelector('#copy-text.done')
    await press('#more')
    await check('share')
    await press('[data-image=story]')
    await page.waitForSelector('#image[open]')
    await page.evaluate(() => document.querySelector<HTMLImageElement>('#image-preview')?.decode())
    await check('story')
    await press('#image [data-close]')
    await press('#share [data-close]')

    await page.goto(link + '#view')
    await page.waitForSelector('#payer:not([hidden])')
    assert.equal(await page.locator('.line').count(), 2)
    await press('.line .copy')
    await page.waitForSelector('.line .copy.done')
    await check('pay')
    await page.goto(`${origin}/${handle}/edit`)
    await page.waitForSelector('#workbench:not([hidden])')
    await check('edit')
    await press('[data-open=delete]')
    await press('#delete-yes')
    await page.waitForURL(`${origin}/`)
  } catch (error) {
    problems.push(error instanceof Error ? error.message : String(error))
  } finally {
    await browser.close()
  }
  const found = [...new Set(problems)]
  console.log(found.length ? `FAIL ${device}\n     ${found.join('\n     ')}` : `ok   ${device}`)
  if (found.length) process.exitCode = 1
}

const queue = Object.keys(targets).filter((name) => !process.env.ONLY || name.includes(process.env.ONLY))
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let device = queue.shift(); device; device = queue.shift()) await run(device)
}))
