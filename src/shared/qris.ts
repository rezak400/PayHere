import { err, ok, type Result } from './result.ts'

export type Qris = { payload: string; merchant: string; city: string }
export type QrisError = 'qrisInvalid' | 'qrisDynamic'

const MAX_LENGTH = 512

/** CRC-16/CCITT-FALSE, as EMVCo requires for tag 63. */
export function crc16(text: string): string {
  let crc = 0xffff
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

function parseTlv(text: string): Map<string, string> | undefined {
  const fields = new Map<string, string>()
  let at = 0
  while (at < text.length) {
    const head = /^(\d\d)(\d\d)$/.exec(text.slice(at, at + 4))
    const [, tag, length] = head ?? []
    if (!tag || !length || fields.has(tag)) return undefined
    const value = text.slice(at + 4, at + 4 + Number(length))
    if (value.length !== Number(length)) return undefined
    fields.set(tag, value)
    at += 4 + value.length
  }
  return fields
}

const isQrisAccount = (tag: string, value: string): boolean =>
  Number(tag) >= 26 && Number(tag) <= 51 && (parseTlv(value)?.get('00') ?? '').toUpperCase().startsWith('ID.CO.')

export function parseQris(input: unknown): Result<Qris, QrisError> {
  if (typeof input !== 'string') return err('qrisInvalid')
  const payload = input.trim()
  if (payload.length > MAX_LENGTH || /[\p{Cc}\p{Cf}]/u.test(payload)) return err('qrisInvalid')
  const body = payload.slice(0, -4)
  if (!body.endsWith('6304') || crc16(body) !== payload.slice(-4).toUpperCase()) return err('qrisInvalid')
  const fields = parseTlv(payload)
  const merchant = fields?.get('59')?.trim()
  if (!fields || !merchant || fields.get('00') !== '01' || fields.get('58') !== 'ID' || fields.get('53') !== '360') {
    return err('qrisInvalid')
  }
  if (![...fields].some(([tag, value]) => isQrisAccount(tag, value))) return err('qrisInvalid')
  // Method 12 is a one-time code for a single bill. It stops working after the first payment.
  if (fields.get('01') === '12') return err('qrisDynamic')
  return ok({ payload, merchant, city: fields.get('60')?.trim() ?? '' })
}
