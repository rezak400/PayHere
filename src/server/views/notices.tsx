import type { FC } from 'hono/jsx'
import { fill } from '../../shared/i18n/fill.ts'
import type { Dict } from '../../shared/i18n/en.ts'
import { SOURCE_URL } from '../../shared/site.ts'

export const NotFoundView: FC<{ t: Dict }> = ({ t }) => (
  <section class="slip notice">
    <div class="slip-head"><h1>{t.pageMissing}</h1></div>
    <div class="fields"><a class="button wide" href="/">{t.home}</a></div>
  </section>
)

/** Each heading is a question people ask before they type an account number. */
export const PrivacyView: FC<{ t: Dict }> = ({ t }) => (
  <section class="slip notice">
    <div class="slip-head"><h1>{t.dataLink}</h1></div>
    <div class="fields prose">
      {([
        [t.askCollect, [t.privacyLocal, t.privacyQris]],
        [t.askPin, [t.privacyPin]],
        [t.askSee, [t.privacySee, t.privacyApps]],
        [t.askServer, [t.privacyServer, t.privacyTracking]],
        [t.askKeep, [t.privacyKeep, fill(t.privacyDelete, { edit: t.editAccounts, delete: t.deleteAll })]],
        [t.askProof, [t.privacyProof]],
      ] as const).map(([question, answers]) => (
        <section><h2>{question}</h2>{answers.map((answer) => <p>{answer}</p>)}</section>
      ))}
      <a href={SOURCE_URL} rel="noopener">{t.sourceCode}</a>
      <a class="button wide" href="/">{t.home}</a>
    </div>
  </section>
)

export const TermsView: FC<{ t: Dict }> = ({ t }) => (
  <section class="slip notice">
    <div class="slip-head"><h1>{t.terms}</h1></div>
    <div class="fields prose">
      {[t.termsService, t.termsData, t.termsRules, t.termsCheck, t.termsLogos].map((text) => <p>{fill(text, { brand: t.brand })}</p>)}
      <a href="/privacy">{t.dataLink}</a>
    </div>
  </section>
)
