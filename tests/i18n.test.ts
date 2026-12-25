import { expect, test } from 'vitest'
import { dictionaries } from '../src/shared/i18n/index.ts'
import { localeCodes } from '../src/shared/locales.ts'

const slots = (text: string) => [...text.matchAll(/\{\w+\}/g)].map(([slot]) => slot).sort()

test.each(localeCodes)('%s fills every string with the same slots as English', (locale) => {
  const source = Object.entries(dictionaries.en)
  const dict = new Map(Object.entries(dictionaries[locale]))
  const wrong = source.filter(([key, text]) => {
    const translated = dict.get(key)
    return !translated?.trim() || slots(translated).join() !== slots(text).join()
  })
  expect(wrong.map(([key]) => key)).toEqual([])
  expect(dict.size).toBe(source.length)
})

test.each(localeCodes)('%s has no em or en dash', (locale) => {
  expect(Object.values(dictionaries[locale]).filter((text) => /[\u2013\u2014]/.test(text))).toEqual([])
})
