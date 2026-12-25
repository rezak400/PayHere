import jsQR from 'jsqr'
import { parseQris, type Qris, type QrisError } from '../shared/qris.ts'
import { err, type Result } from '../shared/result.ts'

// A phone photo is easier to read small, and a tiny screenshot is easier to read as it is.
const LONGEST_SIDES = [1000, 1800, 500]

/** Reads the QR code on this device. The image never leaves the browser. */
export async function readQris(file: File): Promise<Result<Qris, QrisError | 'qrisUnreadable'>> {
  const bitmap = await createImageBitmap(file).catch(() => undefined)
  if (!bitmap) return err('qrisUnreadable')
  const longest = Math.max(bitmap.width, bitmap.height)
  const sizes = new Set(LONGEST_SIDES.map((side) => Math.min(side, longest)))
  try {
    for (const side of sizes) {
      const width = Math.max(1, Math.round((bitmap.width * side) / longest))
      const height = Math.max(1, Math.round((bitmap.height * side) / longest))
      const ctx = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d', { willReadFrequently: true })
      if (!ctx) break
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(bitmap, 0, 0, width, height)
      const code = jsQR(ctx.getImageData(0, 0, width, height).data, width, height)
      if (code?.data) return parseQris(code.data)
    }
  } finally {
    bitmap.close()
  }
  return err('qrisUnreadable')
}
