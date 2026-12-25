import { crc16 } from '../src/shared/qris.ts'

const tlv = (tag: string, value: string): string => tag + String(value.length).padStart(2, '0') + value

/** Builds an obviously fake but well-formed QRIS payload. */
export function fakeQris({ merchant = 'WARUNG CONTOH', method = '11' }: { merchant?: string; method?: string } = {}): string {
  const body =
    tlv('00', '01') +
    tlv('01', method) +
    tlv('26', tlv('00', 'ID.CO.CONTOH.WWW') + tlv('01', '936000000000000000') + tlv('02', '0000000000')) +
    tlv('51', tlv('00', 'ID.CO.QRIS.WWW') + tlv('02', 'ID0000000000000') + tlv('03', 'UMI')) +
    tlv('52', '0000') + tlv('53', '360') + tlv('58', 'ID') + tlv('59', merchant) + tlv('60', 'JAKARTA') + tlv('61', '10110') +
    '6304'
  return body + crc16(body)
}
