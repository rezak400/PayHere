import { isThemeId, type ThemeId } from '../shared/themes.ts'
import { $ } from './dom.ts'
import { saveTheme } from './store.ts'

const root = document.documentElement
const color = (name: string): string => getComputedStyle(root).getPropertyValue(`--${name}`).trim()

/** The colors of the current theme, for drawing on a canvas. */
export const palette = () => ({
  desk: color('desk'), paper: color('paper'), text: color('text'), soft: color('soft'), rule: color('rule'), accent: color('accent'),
})
export type Palette = ReturnType<typeof palette>

function markChoice(id: string): void {
  for (const input of document.querySelectorAll<HTMLInputElement>('[data-theme-choice]')) input.checked = input.value === id
}

function apply(id: ThemeId): void {
  root.dataset.theme = id
  saveTheme(id)
  $('meta[name=theme-color]', HTMLMetaElement).content = color('desk')
  markChoice(id)
}

/** One choice colors the app and the shared image. public/early.js restores it before the first paint. */
export function bindThemes(onChange: () => void): void {
  markChoice(root.dataset.theme ?? '')
  document.addEventListener('change', ({ target }) => {
    if (!(target instanceof HTMLInputElement) || !target.matches('[data-theme-choice]') || !isThemeId(target.value)) return
    apply(target.value)
    onChange()
  })
}
