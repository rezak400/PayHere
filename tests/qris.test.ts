import { expect, test } from 'vitest'
import { crc16, parseQris } from '../src/shared/qris.ts'
import { fakeQris } from './fixtures.ts'

test('CRC matches the published CCITT-FALSE check value', () => {
  expect(crc16('123456789')).toBe('29B1')
})

test('reads the merchant and city', () => {
  const payload = fakeQris({ merchant: 'TOKO CONTOH' })
  expect(parseQris(`${payload}\n`)).toEqual({ ok: true, value: { payload, merchant: 'TOKO CONTOH', city: 'JAKARTA' } })
})

test('rejects a payload with one changed character', () => {
  expect(parseQris(fakeQris().replace('WARUNG', 'WARANG'))).toEqual({ ok: false, error: 'qrisInvalid' })
})

const signed = (body: string) => body + crc16(body)

test('rejects a correct checksum around the wrong content', () => {
  const body = fakeQris().slice(0, -4)
  expect(parseQris(signed(body.replace('5802ID', '5802SG')))).toEqual({ ok: false, error: 'qrisInvalid' })
  expect(parseQris(signed(body.replaceAll('ID.CO.', 'SG.CO.')))).toEqual({ ok: false, error: 'qrisInvalid' })
  expect(parseQris(signed('https://evil.example/6304'))).toEqual({ ok: false, error: 'qrisInvalid' })
})

test('explains that a one-time code will not work', () => {
  expect(parseQris(fakeQris({ method: '12' }))).toEqual({ ok: false, error: 'qrisDynamic' })
})
