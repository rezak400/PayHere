import { describe, expect, test } from 'vitest'
import { isDuplicate, numberIn, numberState } from '../src/shared/entry.ts'
import { parseMethod } from '../src/shared/page.ts'

describe('a number while it is typed', () => {
  test.each([
    ['bca', '', 'empty'], ['bca', '123456789', 'short'], ['bca', '1234567890', 'done'], ['bca', '12345678901', 'long'],
    ['seabank', '901200000000', 'done'], ['seabank', '90120000000', 'unusual'], ['seabank', '901200', 'short'],
    ['gopay', '0', 'short'], ['gopay', '62', 'short'], ['gopay', '02', 'start'], ['gopay', '0812000000', 'done'], ['gopay', '08120000000000', 'long'],
    ['uob', '12345678901', 'done'],
  ])('%s %s is %s', (provider, number, state) => {
    expect(numberState(provider as 'bca', number)).toBe(state)
  })
})

describe('a copied text', () => {
  test('gives the account number, not the bank code beside it', () => {
    expect(numberIn('bca', 'Transfer ke BCA (014)\n123-456-7890\na.n. Rina Contoh')).toBe('1234567890')
  })
  test('leaves out a bank code on the same line', () => {
    expect(numberIn('bca', 'BCA (014) 1234567890')).toBe('1234567890')
    expect(numberIn('bca', '014 1234567890')).toBe('1234567890')
    expect(numberIn('permata', 'Permata (013) 1234567890')).toBe('1234567890')
    expect(numberIn('seabank', 'SeaBank 535 901200000000')).toBe('901200000000')
  })
  test('keeps a number that begins like the bank code', () => {
    expect(numberIn('bca', '014 123 4567')).toBe('0141234567')
  })
  test('gives a phone number as 08', () => {
    expect(numberIn('gopay', 'GoPay +62 812-0000-0000')).toBe('081200000000')
  })
  test('keeps every digit when nothing fits, so nobody sends a cut number', () => {
    expect(numberIn('bca', '12345678901234')).toBe('12345678901234')
    expect(numberIn('bca', 'no number')).toBe('')
  })
})

test('the same account counts as a duplicate, unless it is the one being changed', () => {
  const method = (id: string, number: string) => {
    const parsed = parseMethod({ id, kind: 'account', provider: 'bca', number, holder: 'Rina Contoh' })
    if (!parsed.ok) throw new Error('invalid')
    return parsed.value
  }
  const saved = [method('aaaa', '1234567890')]
  expect(isDuplicate(method('bbbb', '1234567890'), saved)).toBe(true)
  expect(isDuplicate(method('aaaa', '1234567890'), saved)).toBe(false)
  expect(isDuplicate(method('bbbb', '1234567891'), saved)).toBe(false)
})
