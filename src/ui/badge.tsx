import type { FC } from 'hono/jsx'

const FONT_SIZE = [0, 26, 22, 18, 14.5]

/** Drawn as SVG because the CSP allows no inline styles, and fill attributes are not styles. */
export const Badge: FC<{ monogram: string; color: string }> = ({ monogram, color }) => (
  <svg class="badge" viewBox="0 0 52 40" width="52" height="40" aria-hidden="true">
    <rect width="52" height="40" rx="6" fill={color} />
    <text x="26" y="21" fill="#fff" font-size={FONT_SIZE[monogram.length] ?? 14.5} text-anchor="middle" dominant-baseline="central">
      {monogram}
    </text>
  </svg>
)
