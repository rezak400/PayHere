import type { Locale } from '../locales.ts'
import { ar } from './ar.ts'
import { en, type Dict } from './en.ts'
import { es } from './es.ts'
import { id } from './id.ts'
import { ja } from './ja.ts'
import { jv } from './jv.ts'
import { ko } from './ko.ts'
import { ms } from './ms.ts'
import { su } from './su.ts'
import { zh } from './zh.ts'

export { fill } from './fill.ts'
export type { Dict }

export const dictionaries: Record<Locale, Dict> = { id, en, ms, jv, su, zh, ja, ko, ar, es }
