import type { Dict } from '../shared/i18n/en.ts'
import type { Locale } from '../shared/locales.ts'

/** Data the server hands to the page script through <script type="application/json" id="boot">. */
export type Boot = { t: Dict; locale: Locale }
