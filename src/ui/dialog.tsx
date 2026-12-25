import type { FC } from 'hono/jsx'
import type { Dict } from '../shared/i18n/en.ts'
import { Icon } from './icons.tsx'

export const DialogHead: FC<{ t: Dict; id: string; title: string }> = ({ t, id, title }) => (
  <div class="dialog-head">
    {/* Opening on the title keeps the close button from looking pressed. */}
    <h2 id={id} tabindex={-1} autofocus>{title}</h2>
    <button type="button" class="icon-button" data-close aria-label={t.close}><Icon name="close" /></button>
  </div>
)
