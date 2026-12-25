import type { FC } from 'hono/jsx'
import type { Dict } from '../shared/i18n/en.ts'
import { THEMES, themeIds } from '../shared/themes.ts'

/** Each option carries data-theme, so its drawing shows the real colors of that theme. */
export const ThemePicker: FC<{ t: Dict; name: string; compact?: boolean }> = ({ t, name, compact }) => (
  <fieldset class={compact ? 'themes compact' : 'themes'}>
    <legend class="visually-hidden">{t.theme}</legend>
    {themeIds.map((id) => (
      <label class="theme" data-theme={id} title={compact ? t[THEMES[id]] : undefined}>
        <input type="radio" name={name} value={id} data-theme-choice class="visually-hidden" />
        <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true">
          <rect class="fill-desk" width="64" height="64" />
          {compact ? <path class="fill-accent" d="M64 0v64H0z" /> : (
            <>
              <path class="fill-paper" d="M14 12h36v42l-4.5-3.5L41 54l-4.5-3.5L32 54l-4.5-3.5L23 54l-4.5-3.5L14 54z" />
              <path class="fill-accent" d="M14 12h36v15H14z" />
              <path class="line-text" d="M20 35h24M20 42h15" />
            </>
          )}
        </svg>
        <span class={compact ? 'visually-hidden' : undefined}>{t[THEMES[id]]}</span>
      </label>
    ))}
  </fieldset>
)
