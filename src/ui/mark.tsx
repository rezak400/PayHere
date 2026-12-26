import type { FC } from 'hono/jsx'

export const Mark: FC = () => (
  <svg class="mark" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
    <path fill="#2536d9" d="M5 2h22a2 2 0 0 1 2 2v25l-3.3-2.6-3.3 2.6-3.2-2.6L16 29l-3.2-2.6L9.6 29l-3.3-2.6L3 29V4a2 2 0 0 1 2-2Z" />
    <path stroke="#fff" stroke-width="3" stroke-linecap="round" d="M9 10h14M9 17h8" />
  </svg>
)
