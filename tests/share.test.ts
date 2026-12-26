import { describe, expect, test } from 'vitest'
import { metaTags, siteMeta } from '../src/server/meta.ts'
import { dictionaries } from '../src/shared/i18n/index.ts'
import { matchAcceptLanguage, metaLocale, uiLocale } from '../src/shared/locales.ts'
import { parsePage, type Page } from '../src/shared/page.ts'
import { shareText, whatsappUrl } from '../src/shared/share.ts'
import { formatRupiah } from '../src/shared/text.ts'
import { fakeQris } from './fixtures.ts'

describe('language', () => {
  test('follows Accept-Language weights and skips languages we lack', () => {
    expect(matchAcceptLanguage('fr-FR,ja;q=0.5,es-MX;q=0.9')).toBe('es')
    expect(matchAcceptLanguage('in-ID')).toBe('id')
    expect(matchAcceptLanguage('constructor')).toBeUndefined()
  })

  test('query beats cookie, cookie beats browser, browser beats the default', () => {
    const signals = { query: 'ar', cookie: 'ko', acceptLanguage: 'es', pageLocale: 'ms' as const }
    expect(uiLocale(signals)).toBe('ar')
    expect(uiLocale({ ...signals, query: 'xx' })).toBe('ko')
    expect(uiLocale({ ...signals, query: undefined, cookie: undefined })).toBe('es')
    expect(uiLocale({ query: undefined, cookie: undefined, acceptLanguage: 'fr', pageLocale: 'ms' })).toBe('ms')
  })

  test('link previews use the language the link names', () => {
    expect(metaLocale({ query: undefined, pageLocale: 'id' })).toBe('id')
    expect(metaLocale({ query: 'ja', pageLocale: 'id' })).toBe('ja')
  })
})

const page = (methods: object[]): Page => {
  const parsed = parsePage({ name: 'Rina Contoh', methods: methods.map((method, i) => ({ id: `aaa${i}`, ...method })) })
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.error))
  return parsed.value
}

describe('the chat message', () => {
  test('writes out the accounts and the request, and carries no link', () => {
    const chosen = page([
      { kind: 'account', provider: 'bca', number: '1234567890', holder: 'Rina Contoh' },
      { kind: 'account', provider: 'other', customName: 'Bank Contoh', number: '12345678', holder: 'Budi' },
      { kind: 'qris', payload: fakeQris() },
    ])
    expect(shareText(dictionaries.en, chosen, { amount: 50000, note: 'Dinner' })).toBe(`Hi, here is how to pay Rina Contoh:

*BCA* (Bank code 014)
1234567890
Rina Contoh

*Bank Contoh*
12345678
Budi

*QRIS*
WARUNG CONTOH
I will send the QR code as an image.

Amount: Rp50.000
For: Dinner`)
  })

  test('points at the QR code in the image when both are sent together', () => {
    const chosen = page([{ kind: 'qris', payload: fakeQris() }])
    expect(shareText(dictionaries.en, chosen, {}, { withImage: true })).toBe('Hi, here is how to pay Rina Contoh:\n\n*QRIS*\nWARUNG CONTOH\nScan the QR code in the image.')
  })

  test('leaves out what was not asked for', () => {
    const chosen = page([{ kind: 'link', provider: 'paypal', url: 'paypal.me/rina' }])
    expect(shareText(dictionaries.id, chosen, {})).toBe('Halo, ini rekening Rina Contoh:\n\n*PayPal.me*\nhttps://paypal.me/rina')
  })

  test('reaches WhatsApp unchanged', () => {
    const text = "Rina's *BCA* & café\n100% #1"
    expect(new URL(whatsappUrl(text)).searchParams.get('text')).toBe(text)
  })

  test('shows rupiah with dots', () => {
    expect([950, 50000, 1234567].map(formatRupiah)).toEqual(['Rp950', 'Rp50.000', 'Rp1.234.567'])
  })
})

test('the preview of the site names its image and language', () => {
  const tags = metaTags(siteMeta('/', { t: dictionaries.en, locale: 'en', origin: 'https://pay.zatech.id', lang: 'en' }))
  expect(tags).toContainEqual({ property: 'og:title', content: 'Pay Here: Your account numbers, ready to send' })
  expect(tags).toContainEqual({ property: 'og:url', content: 'https://pay.zatech.id/?lang=en' })
  expect(tags).toContainEqual({ property: 'og:image', content: 'https://pay.zatech.id/og/en.png?v=test' })
})
