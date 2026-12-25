import type { Dict } from './i18n/en.ts'

/** Each theme and the name of its color. The colors themselves are in src/styles/main.css. */
export const THEMES = {
  pink: 'colorPink',
  night: 'colorNight',
  red: 'colorRed',
  blue: 'colorBlue',
  green: 'colorGreen',
  purple: 'colorPurple',
  brown: 'colorBrown',
  grey: 'colorGrey',
} as const satisfies Record<string, keyof Dict>

export type ThemeId = keyof typeof THEMES

export const isThemeId = (value: unknown): value is ThemeId => typeof value === 'string' && Object.hasOwn(THEMES, value)
export const themeIds: readonly ThemeId[] = Object.keys(THEMES).filter(isThemeId)
