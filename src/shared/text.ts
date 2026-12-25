/** Collapses whitespace and drops control, zero-width and bidi override characters that could disguise text. */
export function cleanText(input: unknown, max: number): string {
  if (typeof input !== 'string') return ''
  const text = input
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return max === Infinity ? text : [...text].slice(0, max).join('').trim()
}

export const groupDigits = (digits: string): string[] => digits.match(/.{1,4}/g) ?? []

export const groupThousands = (digits: string): string => digits.replace(/\B(?=(\d{3})+$)/g, '.')

export const formatRupiah = (amount: number): string => `Rp${groupThousands(String(amount))}`
