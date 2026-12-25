export const CARD_WIDTH = 1200
export const CARD_HEIGHT = 630
export const CARD_MAX_BYTES = 300 * 1024

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const IHDR = [0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]
const IEND = [0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]

const matches = (bytes: Uint8Array, at: number, expected: readonly number[]): boolean =>
  expected.every((byte, i) => bytes[at + i] === byte)

export function isCardPng(bytes: Uint8Array): boolean {
  if (bytes.length < 57 || bytes.length > CARD_MAX_BYTES) return false
  if (!matches(bytes, 0, SIGNATURE) || !matches(bytes, 8, IHDR) || !matches(bytes, bytes.length - 8, IEND)) return false
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return view.getUint32(16) === CARD_WIDTH && view.getUint32(20) === CARD_HEIGHT
}
