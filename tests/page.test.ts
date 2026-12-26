import { describe, expect, test } from 'vitest'
import { parseMethod, parsePage } from '../src/shared/page.ts'
import { linkIds, LINKS, normalizeLink } from '../src/shared/providers.ts'
import { fakeQris } from './fixtures.ts'

const account = (provider: string, number: string, extra = {}) =>
  parseMethod({ id: 'aaaa', kind: 'account', provider, number, holder: 'Rina Contoh', ...extra })

describe('account numbers', () => {
  test('keep only the digits of a bank number', () => {
    expect(account('bca', '123-456 7890')).toEqual({
      ok: true,
      value: { id: 'aaaa', kind: 'account', provider: 'bca', number: '1234567890', holder: 'Rina Contoh' },
    })
  })

  test('reject a BCA number with nine digits', () => {
    expect(account('bca', '123456789')).toEqual({ ok: false, error: [{ field: 'number', code: 'numberLength' }] })
  })

  test('reject letters instead of dropping them', () => {
    expect(account('mandiri', '1234567890123x')).toEqual({ ok: false, error: [{ field: 'number', code: 'numberLength' }] })
  })

  test.each(['081200000000', '+62 812-0000-0000', '6281200000000', '62081200000000', '81200000000'])('write %s as an 08 number', (typed) => {
    expect(account('gopay', typed)).toMatchObject({ ok: true, value: { number: '081200000000' } })
  })

  test('reject a landline for an e-wallet', () => {
    expect(account('ovo', '0215550000')).toEqual({ ok: false, error: [{ field: 'number', code: 'phoneInvalid' }] })
  })

  test('tell a wrong length apart from a wrong start', () => {
    expect(account('ovo', '0812345')).toEqual({ ok: false, error: [{ field: 'number', code: 'numberLength' }] })
  })

  test.each([['blu', '001200000000'], ['seabank', '901200000000'], ['jago', '100000000000'], ['jenius', '90010000000'], ['neo', '1000000000000000'], ['permata', '100000000']])('accept a %s number', (provider, number) => {
    expect(account(provider, number)).toMatchObject({ ok: true, value: { number } })
  })

  test('need a bank name only for other banks', () => {
    expect(account('other', '12345678')).toEqual({ ok: false, error: [{ field: 'customName', code: 'customNameRequired' }] })
    expect(account('other', '12345678', { customName: 'Bank Contoh' })).toMatchObject({ ok: true, value: { customName: 'Bank Contoh' } })
    expect(account('bca', '1234567890', { customName: 'Official' })).toEqual({
      ok: true,
      value: { id: 'aaaa', kind: 'account', provider: 'bca', number: '1234567890', holder: 'Rina Contoh' },
    })
  })

  test('reject a provider name inherited from Object', () => {
    expect(account('constructor', '1234567890')).toEqual({ ok: false, error: [{ field: 'provider', code: 'methodInvalid' }] })
  })
})

describe('payment links', () => {
  test('get https when the scheme is missing, and lose their query and hash', () => {
    expect(normalizeLink('paypal', 'paypal.me/rinacontoh?next=https://evil.example#x')).toBe('https://paypal.me/rinacontoh')
  })

  test.each([
    ['paypal', 'http://paypal.me/rina'],
    ['paypal', 'https://paypal.me.evil.example/rina'],
    ['paypal', 'https://paypal.me@evil.example/rina'],
    ['paypal', 'https://user@paypal.me/rina'],
    ['paypal', 'https://www.paypal.com/cgi-bin/webscr'],
    ['paypal', 'javascript:alert(1)'],
    ['saweria', 'https://trakteer.id/rina'],
    ['kofi', 'https://ko-fi.com/'],
    ['danalink', 'https://link.dana.id/minta?full_url=https://evil.example/x'],
  ] as const)('%s rejects %s', (provider, url) => {
    expect(normalizeLink(provider, url)).toBeUndefined()
  })

  test('keep a DANA target that stays on dana.id', () => {
    expect(normalizeLink('danalink', 'https://link.dana.id/minta?full_url=https://qr.dana.id/v1/000&utm=x')).toBe(
      'https://link.dana.id/minta?full_url=https%3A%2F%2Fqr.dana.id%2Fv1%2F000',
    )
  })

  test('accept the example shown in the form', () => {
    const accepted = linkIds.filter((id) => id !== 'danalink').map((id) => normalizeLink(id, LINKS[id].example))
    expect(accepted).toEqual([
      'https://paypal.me/rina', 'https://wise.com/pay/me/rina', 'https://saweria.co/rina', 'https://trakteer.id/rina', 'https://ko-fi.com/rina',
    ])
  })
})

describe('a page', () => {
  const valid = {
    name: '  Rina\u202e   Contoh\n',
    methods: [{ id: 'aaaa', kind: 'qris', payload: fakeQris() }],
    admin: true,
  }

  test('comes out clean, with nothing the caller added', () => {
    expect(parsePage(valid)).toEqual({
      ok: true,
      value: { name: 'Rina Contoh', methods: [{ id: 'aaaa', kind: 'qris', payload: fakeQris() }] },
    })
  })

  test('reports every problem at once, by field', () => {
    const bad = { name: '', methods: [{ id: 'aaaa', kind: 'account', provider: 'bca', number: '1', holder: '' }] }
    expect(parsePage(bad)).toEqual({
      ok: false,
      error: [
        { field: 'name', code: 'nameRequired' },
        { field: 'methods.0.number', code: 'numberLength' },
        { field: 'methods.0.holder', code: 'holderRequired' },
      ],
    })
  })

  test('holds between 1 and 20 methods', () => {
    expect(parsePage({ ...valid, methods: [] })).toEqual({ ok: false, error: [{ field: 'methods', code: 'methodsRequired' }] })
    expect(parsePage({ ...valid, methods: Array.from({ length: 21 }, (_, i) => ({ ...valid.methods[0], id: `a${String(i).padStart(3, '0')}` })) })).toEqual({
      ok: false,
      error: [{ field: 'methods', code: 'methodsMany' }],
    })
  })
  test('refuses two methods with the same id', () => {
    const [method] = valid.methods
    expect(parsePage({ ...valid, methods: [method, method] })).toEqual({
      ok: false,
      error: [{ field: 'methods.1.provider', code: 'methodInvalid' }],
    })
  })
})
