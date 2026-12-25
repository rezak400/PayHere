import type { FC } from 'hono/jsx'
import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import { methodBadge, methodLabel, type Page, type PaymentMethod } from '../shared/page.ts'
import { parseQris } from '../shared/qris.ts'
import { MAX_NOTE, type PayRequest } from '../shared/request.ts'
import { SITE_HOST } from '../shared/site.ts'
import { groupDigits } from '../shared/text.ts'
import { Badge } from '../ui/badge.tsx'
import { Icon } from '../ui/icons.tsx'

export function methodSummary(method: PaymentMethod): { number: string; holder: string } {
  switch (method.kind) {
    case 'account': return { number: groupDigits(method.number).join(' '), holder: method.holder }
    case 'link': return { number: method.url.replace('https://', ''), holder: '' }
    case 'qris': {
      const qris = parseQris(method.payload)
      return { number: '', holder: qris.ok ? qris.value.merchant : '' }
    }
  }
}

const Choice: FC<{ method: PaymentMethod; checked: boolean }> = ({ method, checked }) => {
  const { number, holder } = methodSummary(method)
  return (
    <li>
      <label class="choice">
        <input type="checkbox" name="m" value={method.id} checked={checked} />
        <Badge {...methodBadge(method)} />
        <span class="choice-text">
          <b><bdi>{methodLabel(method)}</bdi></b>
          {number && <span class="choice-number" dir="ltr">{number}</span>}
          {holder && <span class="choice-holder"><bdi>{holder}</bdi></span>}
        </span>
      </label>
    </li>
  )
}

/** Tap accounts, then send. Everything else on the screen stays quieter than that. */
export const Chooser: FC<{ t: Dict; page: Page; request: PayRequest; picked: ReadonlySet<string> }> = ({ t, page, request, picked }) => {
  const occasions = [t.occasionMeal, t.occasionTrip, t.occasionGift, t.occasionRent]
  return (
    <form class="slip chooser" id="chooser" novalidate>
      <header class="slip-head">
        <h1 class={page.name.length > 18 ? 'slip-name long' : 'slip-name'}><bdi>{page.name}</bdi></h1>
        <p class="slip-url" dir="ltr">{SITE_HOST}/{page.handle}</p>
      </header>
      <div class="chooser-bar">
        <p id="picked-count" role="status">{t.pickHint}</p>
        {page.methods.length > 1 && <button type="button" class="text-button" id="pick-all">{t.selectAll}</button>}
      </div>
      <ul class="choices">{page.methods.map((method) => <Choice method={method} checked={picked.has(method.id)} />)}</ul>
      <div class="fields request-fields">
        <div class="field">
          <label for="amount">{t.amount} <span class="optional">({t.optional})</span></label>
          <div class="prefixed" dir="ltr">
            <span aria-hidden="true">Rp</span>
            <input id="amount" inputmode="numeric" autocomplete="off" placeholder="50.000" />
          </div>
        </div>
        <div class="field">
          <label for="note">{t.requestFor} <span class="optional">({t.optional})</span></label>
          <input id="note" maxlength={MAX_NOTE} autocomplete="off" value={request.note} />
          <div class="chips">{occasions.map((text) => <button type="button" class="chip" data-occasion={text}>{text}</button>)}</div>
        </div>
      </div>
    </form>
  )
}

export const ShareBar: FC<{ t: Dict }> = ({ t }) => (
  <div class="share-bar">
    <a class="button large" id="whatsapp" target="_blank" rel="noopener noreferrer">{fill(t.shareWhatsapp, { count: '0' })}</a>
    <button type="button" class="button quiet large" id="copy-text" aria-label={t.copy}>
      <span class="copy-idle"><Icon name="copy" /></span>
      <span class="copy-done" hidden><Icon name="check" /></span>
    </button>
    <button type="button" class="button quiet large" id="more" aria-label={t.more}><Icon name="share" /></button>
  </div>
)
