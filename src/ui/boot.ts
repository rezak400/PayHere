import type { Dict } from '../shared/i18n/en.ts'
import type { Locale } from '../shared/locales.ts'
import type { Page } from '../shared/page.ts'
import type { PayRequest } from '../shared/request.ts'

/** Data the server hands to a page script through <script type="application/json" id="boot">. */
type Common = { t: Dict; locale: Locale }
export type CardText = Pick<Dict, 'payTo' | 'payHere'>
export type PayBoot = Common & { page: Page; request: PayRequest }
export type BuilderBoot = Common & {
  cardText: Record<Locale, CardText>
  source: { mode: 'create'; handle: string } | { mode: 'edit'; page: Page }
}
