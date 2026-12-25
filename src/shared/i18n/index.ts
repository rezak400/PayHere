import type { Locale } from '../locales'
import { ar } from './ar'
import { en, type Dict } from './en'
import { es } from './es'
import { id } from './id'
import { ja } from './ja'
import { jv } from './jv'
import { ko } from './ko'
import { ms } from './ms'
import { su } from './su'
import { zh } from './zh'

export { fill } from './fill'
export type { Dict }

export const dictionaries: Record<Locale, Dict> = { id, en, ms, jv, su, zh, ja, ko, ar, es }
