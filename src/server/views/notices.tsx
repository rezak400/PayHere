import type { FC } from 'hono/jsx'
import { fill } from '../../shared/i18n/fill.ts'
import type { Dict } from '../../shared/i18n/en.ts'

const Notice: FC<{ title: string; texts: string[] }> = ({ title, texts }) => (
  <section class="slip notice">
    <div class="slip-head"><h1>{title}</h1></div>
    <div class="fields prose">{texts.map((text) => <p>{text}</p>)}</div>
  </section>
)

export const NotFoundView: FC<{ t: Dict }> = ({ t }) => (
  <section class="slip notice">
    <div class="slip-head"><h1>{t.pageMissing}</h1></div>
    <div class="fields"><a class="button wide" href="/">{t.home}</a></div>
  </section>
)

export const PrivacyView: FC<{ t: Dict }> = ({ t }) => (
  <Notice title={t.privacy} texts={[t.privacyLocal, t.privacyKeep, t.privacyQris, t.privacyApps, t.privacyServer, t.privacyTracking]} />
)

export const TermsView: FC<{ t: Dict }> = ({ t }) => (
  <Notice title={t.terms} texts={[t.termsService, t.termsRules, t.termsCheck, t.termsLogos].map((text) => fill(text, { brand: t.brand }))} />
)
