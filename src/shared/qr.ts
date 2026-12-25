import qrcode from 'qrcode-generator'

export type QrMatrix = { size: number; dark: (row: number, col: number) => boolean }

export function qrMatrix(text: string): QrMatrix {
  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  return { size: qr.getModuleCount(), dark: (row, col) => qr.isDark(row, col) }
}

/** One path of horizontal runs, so a QRIS code stays around 5 KB of markup. */
export function qrPath({ size, dark }: QrMatrix): string {
  let path = ''
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      if (!dark(row, col)) continue
      let run = 1
      while (col + run < size && dark(row, col + run)) run++
      path += `M${col} ${row}h${run}v1h-${run}z`
      col += run
    }
  }
  return path
}
