import type { FC } from 'hono/jsx'
import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import { methodBadge, methodLabel, methodSummary, type Page, type PaymentMethod } from '../shared/page.ts'
import { accountProvider } from '../shared/providers.ts'
import { shareText } from '../shared/share.ts'
import type { ThemeId } from '../shared/themes.ts'
import { Badge } from './badge.tsx'
import { examplePage } from './example.ts'
import { Icon } from './icons.tsx'
import { Mark } from './mark.tsx'
import { MessageLines } from './message.tsx'
import { ThemePicker } from './theme-picker.tsx'

type Beat = {
  name: string
  step: number
  /** How long it stays, which is the time to read it. */
  ms: number
  /** The friend's chat, the phone with its bank apps, or this app. */
  view: 'chat' | 'phone' | 'app'
  /** The accounts that are ticked. */
  picked?: readonly string[]
  /** What the finger taps: a data-target in the stage. */
  tap?: string
  theme?: ThemeId
  /** Letters that appear in the message box one by one, or go away again. */
  keys?: 'type' | 'erase'
}

const FINAL = ['bca', 'mandiri'] as const

/** The moments of the story in order. Parts of the stage name the beat they arrive with in data-from. */
export const BEATS: readonly Beat[] = [
  { name: 'typing', step: 0, ms: 1500, view: 'chat' },
  { name: 'ask', step: 0, ms: 2200, view: 'chat' },
  { name: 'reply', step: 0, ms: 2400, view: 'chat', keys: 'type' },
  { name: 'erase', step: 0, ms: 900, view: 'chat', keys: 'erase' },
  { name: 'try-bca', step: 0, ms: 2000, view: 'phone', tap: 'app-bca' },
  { name: 'try-mandiri', step: 0, ms: 2600, view: 'phone', tap: 'app-mandiri' },
  { name: 'panic', step: 0, ms: 2800, view: 'phone' },
  { name: 'drama', step: 0, ms: 2000, view: 'phone' },
  { name: 'stickers', step: 0, ms: 2000, view: 'chat', tap: 'sticker' },
  { name: 'oops', step: 0, ms: 3200, view: 'chat' },
  { name: 'open', step: 1, ms: 1200, view: 'app' },
  { name: 'pick-bca', step: 1, ms: 950, view: 'app', tap: 'bca', picked: ['bca'] },
  { name: 'pick-gopay', step: 1, ms: 950, view: 'app', tap: 'gopay', picked: ['bca', 'gopay'] },
  { name: 'pick-mandiri', step: 1, ms: 950, view: 'app', tap: 'mandiri', picked: ['bca', 'gopay', 'mandiri'] },
  { name: 'drop-gopay', step: 1, ms: 1500, view: 'app', tap: 'gopay', picked: FINAL },
  { name: 'share', step: 2, ms: 1100, view: 'app', tap: 'share', picked: FINAL },
  { name: 'draft', step: 2, ms: 2400, view: 'chat', tap: 'send' },
  { name: 'sent', step: 2, ms: 3000, view: 'chat' },
  { name: 'thanks', step: 2, ms: 2800, view: 'chat' },
  { name: 'image', step: 3, ms: 1100, view: 'app', tap: 'image', picked: FINAL },
  { name: 'sheet', step: 3, ms: 2200, view: 'app', picked: FINAL },
  { name: 'tap-purple', step: 3, ms: 500, view: 'app', tap: 'purple', picked: FINAL },
  { name: 'purple', step: 3, ms: 1200, view: 'app', tap: 'purple', picked: FINAL, theme: 'purple' },
  { name: 'send-image', step: 3, ms: 1000, view: 'app', tap: 'share-image', picked: FINAL, theme: 'purple' },
  { name: 'picture', step: 3, ms: 2400, view: 'chat', theme: 'purple' },
  { name: 'wow', step: 3, ms: 2200, view: 'chat', theme: 'purple' },
  // The picture turns to the theme of the visitor, whose taps on the colors are real.
  { name: 'colors', step: 3, ms: 3000, view: 'chat' },
]

const accountOf = (method: PaymentMethod): string => (method.kind === 'account' ? method.provider : method.kind)

const PHONE_APPS = ['bca', 'gopay', 'mandiri', 'bri', 'dana', 'bni'] as const
const STICKERS_BEFORE = ['😹', '🙏', '🐸', '😎'] as const

const Finger: FC<{ target: string }> = ({ target }) => <i class="finger" data-target={target} />

/** The account number as a chat sticker, which people really do make. */
const AccountSticker: FC = () => (
  <span class="sticker"><span class="sticker-face">😻</span><b>BCA</b><b dir="ltr">1234567890</b></span>
)

/** A small drawing of the image that the app makes, in the colors of the theme. */
const Picture: FC<{ t: Dict; methods: readonly PaymentMethod[] }> = ({ t, methods }) => (
  <span class="picture" data-demo-theme>
    <span class="picture-head"><small>{t.payTo}</small><b>{examplePage.name}</b></span>
    {methods.map((method) => (
      <span class="picture-row"><Badge {...methodBadge(method)} /><span><small>{methodLabel(method)}</small><b dir="ltr">{methodSummary(method).number}</b></span></span>
    ))}
  </span>
)

/** Real logos, so people recognise their own phone. The apps only ask to log in, because nothing here may speak ill of a bank. */
const PhoneScreen: FC<{ t: Dict }> = ({ t }) => (
  <div class="phone">
    <ul class="apps">
      {PHONE_APPS.map((id) => <li><Badge {...accountProvider(id)} /><Finger target={`app-${id}`} /></li>)}
    </ul>
    {(['bca', 'mandiri'] as const).map((id) => (
      <div class="login" data-bank={id}><Badge {...accountProvider(id)} /><span><Icon name="lock" />{t.bankLogin}</span><i class="spinner" /></div>
    ))}
    <p class="mood"><i>?</i><span>🤔</span><span>😰</span><span>😫</span><i>?</i><i>?</i><i>?</i></p>
    <div class="notices">
      <p class="notice" data-from="try-mandiri" hidden><b>Dimas</b><span dir="auto">{t.chatSlow}</span></p>
      <p class="notice" data-from="panic" hidden><b>Dimas</b><span dir="auto">{t.chatHurry}</span></p>
    </div>
    <p class="drama"><span>😤</span><b dir="auto">{t.chatDrama}</b></p>
  </div>
)

/**
 * Someone asks for the account number in a chat. First comes the usual way: an answer that stops at the number, a hunt through bank apps while the friend waits, and a sticker.
 * Then the app answers with two accounts at once, first as text and then as an image with the same text. The steps beside it say the same in words.
 */
export const StoryStage: FC<{ t: Dict }> = ({ t }) => {
  const [first = examplePage.methods[0], ...rest] = examplePage.methods.filter((method) => FINAL.some((id) => id === accountOf(method)))
  const sent: Page['methods'] = [first, ...rest]
  const answer = shareText(t, { name: examplePage.name, methods: sent }, {})
  return (
    <div class="stage" id="story-stage" data-beat="typing" data-view="chat" aria-hidden="true">
      <div class="wa">
        <p class="wa-head"><svg viewBox="0 0 32 32" width="32" height="32"><circle cx="16" cy="16" r="16" fill="#ffffff40" /><path fill="#fff" d="M16 16a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM6.5 26c1-5 4.5-7.5 9.5-7.5s8.5 2.5 9.5 7.5z" /></svg><b>Dimas</b></p>
        <div class="wa-chat">
          <p class="wa-bubble them" data-from="ask" hidden dir="auto">{t.chatQuestion}</p>
          <p class="wa-bubble them" data-from="try-mandiri" hidden dir="auto">{t.chatSlow}</p>
          <p class="wa-bubble them" data-from="panic" hidden dir="auto">{t.chatHurry}</p>
          <p class="wa-bubble them" data-from="drama" hidden dir="auto">{t.chatDrama}</p>
          <p class="wa-sticker" data-from="oops" hidden><AccountSticker /></p>
          <p class="wa-bubble them" data-from="oops" hidden dir="auto">{t.chatSticker}</p>
          <p class="wa-bubble me as-text" data-from="sent" hidden dir="auto"><MessageLines text={answer} /></p>
          <p class="wa-bubble them as-text" data-from="thanks" hidden dir="auto">{t.chatThanks}</p>
          <p class="wa-bubble me with-picture" data-from="picture" hidden><Picture t={t} methods={sent} /><span class="caption" dir="auto"><MessageLines text={answer} /></span></p>
          <p class="wa-bubble them" data-from="wow" hidden dir="auto">{t.chatWow}</p>
          <p class="wa-bubble them wa-dots"><i /><i /><i /></p>
        </div>
        <div class="wa-compose">
          <p class="wa-typed" dir="auto" />
          <p class="wa-draft" dir="auto"><MessageLines text={answer} /></p>
          <span class="wa-send"><Icon name="send" /><Finger target="send" /></span>
        </div>
        <div class="wa-tray">
          {STICKERS_BEFORE.map((face) => <span class="sticker-face">{face}</span>)}
          <span class="wa-found"><AccountSticker /><Finger target="sticker" /></span>
          <span class="sticker-face">🫠</span>
        </div>
      </div>
      <PhoneScreen t={t} />
      <div class="mini" data-demo-theme>
        <p class="mini-bar"><Mark /><span>{t.brand}</span></p>
        <p class="mini-head">{examplePage.name}</p>
        <ul>
          {examplePage.methods.map((method) => (
            <li data-account={accountOf(method)}>
              <Badge {...methodBadge(method)} />
              <span class="choice-text"><b>{methodLabel(method)}</b><span class="choice-number" dir="ltr">{methodSummary(method).number || methodSummary(method).holder}</span></span>
              <span class="mini-tick"><Icon name="check" /><Finger target={accountOf(method)} /></span>
            </li>
          ))}
        </ul>
        <p class="mini-share"><span class="button">{examplePage.methods.map((_, count) => <span class={count ? 'count' : 'count on'}>{fill(t.shareWhatsapp, { count: String(count) })}</span>)}<Finger target="share" /></span><span class="button quiet"><Icon name="image" /><Finger target="image" /></span></p>
        <div class="mini-sheet">
          <div class="mini-preview"><Picture t={t} methods={sent} /></div>
          <p class="mini-option"><span>{t.withText}</span><span class="mini-tick"><Icon name="check" /></span></p>
          <p class="mini-send"><span class="button"><Icon name="share" />{t.shareImage}<Finger target="share-image" /></span></p>
        </div>
      </div>
    </div>
  )
}

/** Outside the stage, because these colors are real: tapping one changes the theme of the app. */
export const StoryThemes: FC<{ t: Dict }> = ({ t }) => (
  <div class="story-themes" id="story-themes" data-demo-theme data-from="sheet" hidden>
    <ThemePicker t={t} name="story-theme" compact />
    <Finger target="purple" />
  </div>
)

export const StorySteps: FC<{ t: Dict }> = ({ t }) => (
  <ol class="story-steps">
    {[t.stepAsk, t.stepPick, t.stepSend, t.stepTheme].map((text, step) => (
      <li><button type="button" data-step={step} aria-current={step === 0 ? 'step' : undefined}><span class="step-number">{step + 1}</span><span>{fill(text, { brand: t.brand })}</span></button></li>
    ))}
  </ol>
)
