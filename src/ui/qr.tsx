import type { FC } from 'hono/jsx'
import { qrMatrix, qrPath } from '../shared/qr.ts'

export const QrSvg: FC<{ text: string; label: string }> = ({ text, label }) => {
  const matrix = qrMatrix(text)
  const side = matrix.size + 8
  return (
    <svg class="qr" viewBox={`-4 -4 ${side} ${side}`} role="img" aria-label={label} shape-rendering="crispEdges">
      <rect x="-4" y="-4" width={side} height={side} fill="#fff" />
      <path d={qrPath(matrix)} fill="#000" />
    </svg>
  )
}
