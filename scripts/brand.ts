// Draws the share cards and icons in public/ with the same canvas code the app uses.
// Run `npm run dev` first, then `npm run brand`.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { dictionaries } from '../src/shared/i18n/index.ts'
import { localeCodes } from '../src/shared/locales.ts'

const origin = process.env.ORIGIN ?? 'http://localhost:5183'
const out = new URL('../public/', import.meta.url)
const browser = await chromium.launch()
const page = await browser.newPage()
await page.goto(origin)
await mkdir(new URL('og/', out), { recursive: true })

for (const locale of localeCodes) {
  const t = dictionaries[locale]
  const bytes = await page.evaluate(
    async ({ locale, title, label, text }) => {
      const drawModule = '/src/client/draw.ts'
      const exampleModule = '/src/ui/example.ts'
      const { drawCard } = await import(/* @vite-ignore */ drawModule)
      const { examplePage } = await import(/* @vite-ignore */ exampleModule)
      const png: Blob = await drawCard({
        text, locale, title, label, handle: '',
        methods: [
          ...examplePage.methods,
          { id: 'aaa1', kind: 'account', provider: 'mandiri', number: '', holder: '' },
          { id: 'aaa2', kind: 'account', provider: 'dana', number: '', holder: '' },
          { id: 'aaa3', kind: 'qris', payload: '' },
        ],
      })
      return [...new Uint8Array(await png.arrayBuffer())]
    },
    { locale, title: t.homeTitle, label: t.brand, text: { payTo: t.payTo, payHere: t.payHere } },
  )
  await writeFile(new URL(`og/${locale}.png`, out), Uint8Array.from(bytes))
  console.log(`og/${locale}.png ${Math.round(bytes.length / 1024)} KB`)
}

const mark = (await readFile(new URL('favicon.svg', out), 'utf8')).replace('viewBox="0 0 32 32"', 'viewBox="-10 -9 52 52" width="100%" height="100%"')
for (const [name, size] of [['favicon-32', 32], ['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]] as const) {
  const icon = await browser.newPage({ viewport: { width: size, height: size } })
  const small = size === 32
  const svg = small ? mark.replace('-10 -9 52 52', '0 0 32 32') : mark
  await icon.setContent(`<body style="margin:0;background:${small ? 'transparent' : '#f8d3d7'}">${svg}`)
  await icon.screenshot({ path: new URL(`${name}.png`, out).pathname, omitBackground: true })
  await icon.close()
}
await browser.close()
