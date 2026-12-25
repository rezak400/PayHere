import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { themeIds } from '../src/shared/themes.ts'

const css = readFileSync(`${import.meta.dirname}/../src/styles/main.css`, 'utf8')

function colors(id: string): Map<string, string> {
  const block = css.match(new RegExp(`\\[data-theme=${id}\\] \\{([^}]*)\\}`))?.[1] ?? ''
  return new Map([...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name = '', value = '']) => [name, value]))
}

function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [light = 0, dark = 0] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

test.each(themeIds)('%s sets the same colors as pink, and its text is readable', (id) => {
  const set = colors(id)
  expect([...set.keys()].sort()).toEqual([...colors('pink').keys()].sort())
  const pairs = [
    ['desk-text', 'desk'], ['desk-soft', 'desk'], ['danger', 'desk'],
    ['text', 'paper'], ['soft', 'paper'], ['accent-text', 'paper'], ['danger', 'paper'],
    ['soft', 'tint'], ['accent-text', 'tint'], ['accent-text', 'tint-strong'], ['soft', 'tint-strong'],
  ] as const
  const weak = pairs.filter(([text, back]) => contrast(set.get(text) ?? '#000000', set.get(back) ?? '#000000') < 4.5)
  expect(weak).toEqual([])
  expect(contrast('#ffffff', set.get('accent') ?? '#ffffff')).toBeGreaterThan(4.5)
})
