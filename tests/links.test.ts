import { describe, expect, test } from 'vitest'
import { metaTags, pageMeta } from '../src/server/meta'
import { parseHandle, slugify, suggestHandles, type Handle } from '../src/shared/handle'
import { dictionaries } from '../src/shared/i18n'
import { matchAcceptLanguage, metaLocale, uiLocale } from '../src/shared/locales'
import type { Page } from '../src/shared/page'
import { isCardPng } from '../src/shared/png'
import { parsePayRequest } from '../src/shared/request'
import { embedHtml, embedMarkdown } from '../src/shared/share'
import { formatRupiah } from '../src/shared/text'

const handle = (text: string): Handle => {
  const parsed = parseHandle(text)
  if (!parsed.ok) throw new Error(parsed.error)
  return parsed.value
}

describe('handles', () => {
  test.each([
    ['ab', 'handleLength'], ['a'.repeat(31), 'handleLength'], ['-rina', 'handleChars'], ['rina--c', 'handleChars'],
    ['rina_c', 'handleChars'], ['rina.png', 'handleChars'], ['', 'handleRequired'], ['admin', 'handleReserved'], ['GoPay', 'handleReserved'],
  ])('%s is refused with %s', (input, error) => {
    expect(parseHandle(input)).toEqual({ ok: false, error })
  })

  test('come from a name', () => {
    expect(slugify('Ñandú & Søn 2')).toBe('nandu-s-n-2')
    expect(slugify('رينا')).toBe('')
    expect(slugify('Rina Contoh yang Namanya Panjang Sekali')).toBe('rina-contoh-yang-namanya-panja')
  })

  test('suggestions are valid even next to the length limit', () => {
    expect(suggestHandles(handle('rina'), 0)).toEqual(['rina-id', 'rina1', 'pay-rina', 'rina-1000'])
    expect(suggestHandles(handle('a'.repeat(30)), 0)).toHaveLength(4)
  })
})

describe('language', () => {
  test('follows Accept-Language weights and skips languages we lack', () => {
    expect(matchAcceptLanguage('fr-FR,ja;q=0.5,es-MX;q=0.9')).toBe('es')
    expect(matchAcceptLanguage('in-ID')).toBe('id')
    expect(matchAcceptLanguage('constructor')).toBeUndefined()
  })

  test('query beats cookie, cookie beats browser, browser beats page', () => {
    const signals = { query: 'ar', cookie: 'ko', acceptLanguage: 'es', pageLocale: 'ms' as const }
    expect(uiLocale(signals)).toBe('ar')
    expect(uiLocale({ ...signals, query: 'xx' })).toBe('ko')
    expect(uiLocale({ ...signals, query: undefined, cookie: undefined })).toBe('es')
    expect(uiLocale({ query: undefined, cookie: undefined, acceptLanguage: 'fr', pageLocale: 'ms' })).toBe('ms')
  })

  test('previews use the page language unless the link names one', () => {
    expect(metaLocale({ query: undefined, pageLocale: 'jv' })).toBe('jv')
    expect(metaLocale({ query: 'ja', pageLocale: 'jv' })).toBe('ja')
  })
})

describe('payment requests', () => {
  test('come from the query and drop what is not valid', () => {
    expect(parsePayRequest({ amount: '50000', for: ' Dinner\u202e  on Friday ' })).toEqual({ amount: 50000, note: 'Dinner on Friday' })
    expect(parsePayRequest({ amount: '50.000', for: '' })).toEqual({})
    expect(parsePayRequest({ amount: '0' })).toEqual({})
    expect(parsePayRequest({ for: 'x'.repeat(200) }).note).toHaveLength(60)
  })

  test('show rupiah with dots', () => {
    expect([950, 50000, 1234567].map(formatRupiah)).toEqual(['Rp950', 'Rp50.000', 'Rp1.234.567'])
  })
})

describe('link previews', () => {
  const page: Page = {
    handle: handle('rina-contoh'), name: 'Rina Contoh', locale: 'id', updatedAt: 1, cardVersion: 36,
    methods: [
      { kind: 'account', provider: 'bca', number: '1234567890', holder: 'Rina Contoh' },
      { kind: 'account', provider: 'gopay', number: '081200000000', holder: 'Rina Contoh' },
    ],
  }
  const context = { t: dictionaries.en, locale: 'en' as const, origin: 'https://pay.zatech.id' }

  test('name the methods and never the account numbers', () => {
    const tags = metaTags(pageMeta(page, {}, context))
    expect(tags).toContainEqual({ property: 'og:title', content: 'Pay Rina Contoh' })
    expect(tags).toContainEqual({ property: 'og:description', content: 'BCA, GoPay. Copy the number in one tap.' })
    expect(tags).toContainEqual({ property: 'og:image', content: 'https://pay.zatech.id/rina-contoh/card.png?v=10' })
    expect(JSON.stringify(tags)).not.toContain('1234567890')
  })

  test('carry the request in the title and the URL', () => {
    const meta = pageMeta(page, { amount: 50000, note: 'Dinner' }, context)
    expect(meta.title).toBe('Dinner: Rp50.000 to Rina Contoh')
    expect(meta.url).toBe('https://pay.zatech.id/rina-contoh?amount=50000&for=Dinner')
  })
})

test('embed code cannot be broken out of', () => {
  expect(embedHtml('Pay "A" <b>', 'https://x.test/a')).toContain('>Pay &#34;A&#34; &#60;b&#62;</a>')
  expect(embedMarkdown('Pay A](x)', 'https://x.test/a', 'https://x.test/a.svg')).toBe('[![Pay A\\](x)](https://x.test/a.svg)](https://x.test/a)')
})

describe('card upload', () => {
  const png = (width: number, height: number, size = 100): Uint8Array => {
    const bytes = new Uint8Array(size)
    bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
    new DataView(bytes.buffer).setUint32(16, width)
    new DataView(bytes.buffer).setUint32(20, height)
    bytes.set([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82], size - 8)
    return bytes
  }

  test('takes a 1200x630 PNG of at most 300 KB', () => {
    expect(isCardPng(png(1200, 630))).toBe(true)
    expect(isCardPng(png(1200, 630, 300 * 1024))).toBe(true)
    expect(isCardPng(png(1200, 630, 300 * 1024 + 1))).toBe(false)
    expect(isCardPng(png(630, 1200))).toBe(false)
    expect(isCardPng(new TextEncoder().encode('<svg>'.repeat(40)))).toBe(false)
  })
})
