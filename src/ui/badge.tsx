import type { FC } from 'hono/jsx'
import type { BadgeLook } from '../shared/providers.ts'

const FONT_SIZE = [0, 28, 24, 20, 17]

/** Drawn as SVG because the CSP allows no inline styles, and fill attributes are not styles. */
export const Badge: FC<BadgeLook> = ({ logo, monogram, color }) => (
  <svg class="badge" viewBox="0 0 64 40" width="64" height="40" aria-hidden="true">
    {logo ? (
      <>
        {/* Always white, because the logos are drawn for a light background. */}
        <rect x="0.5" y="0.5" width="63" height="39" rx="6" fill="#fff" stroke="#d9dae3" />
        <image href={`/logos/${logo}.svg`} x="5" y="5" width="54" height="30" />
      </>
    ) : (
      <>
        <rect width="64" height="40" rx="6" fill={color} />
        <text x="32" y="21" fill="#fff" font-size={FONT_SIZE[monogram.length] ?? 17} text-anchor="middle" dominant-baseline="central">
          {monogram}
        </text>
      </>
    )}
  </svg>
)
