import { readdirSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { BANKS, EWALLETS, LINKS, QRIS_BADGE, type BadgeLook } from '../src/shared/providers.ts'

const folder = `${import.meta.dirname}/../public/logos`
const looks: BadgeLook[] = [...Object.values(BANKS), ...Object.values(EWALLETS), ...Object.values(LINKS), QRIS_BADGE]

test('every logo a provider names is a file, and no file is left over', () => {
  const named = new Set(looks.flatMap(({ logo }) => (logo ? [`${logo}.svg`] : [])))
  const files = readdirSync(folder).filter((file) => file.endsWith('.svg'))
  expect([...named].sort()).toEqual(files.sort())
})

test('logo files are plain drawings that load on their own', () => {
  for (const file of readdirSync(folder).filter((name) => name.endsWith('.svg'))) {
    const svg = readFileSync(`${folder}/${file}`, 'utf8')
    expect(svg, file).toContain('xmlns="http://www.w3.org/2000/svg"')
    expect(svg, file).toMatch(/^<svg width="\d+" height="\d+"/)
    expect(svg, file).not.toMatch(/<script|<foreignObject|\son\w+=|href="(?!#)/i)
  }
})
