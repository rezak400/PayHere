import type { FC } from 'hono/jsx'
import { fill } from '../../shared/i18n/fill.ts'
import type { Dict } from '../../shared/i18n/en.ts'
import type { Handle } from '../../shared/handle.ts'
import type { Page } from '../../shared/page.ts'

export const NotFoundView: FC<{ t: Dict; free?: Handle }> = ({ t, free }) => (
  <section class="slip notice">
    <div class="slip-head"><h1>{free ? t.notFoundTitle : t.pageMissing}</h1></div>
    <div class="fields">
      {free && <p>{t.notFoundBody}</p>}
      {free ? (
        <a class="button wide" href={`/?handle=${free}`}>{fill(t.notFoundTake, { handle: free })}</a>
      ) : (
        <a class="button wide" href="/">{t.home}</a>
      )}
    </div>
  </section>
)

export const REPORT_REASONS = ['scam', 'impersonation', 'other'] as const

export const ReportView: FC<{ t: Dict; page: Page; sent?: boolean }> = ({ t, page, sent }) => {
  const reasons = { scam: t.reportScam, impersonation: t.reportImpersonation, other: t.reportOther }
  return (
    <section class="slip notice">
      <div class="slip-head"><h1>{fill(t.reportTitle, { name: page.name })}</h1></div>
      {sent ? (
        <div class="fields"><p role="status">{t.reportThanks}</p><p>{t.reportBody}</p><a class="button wide quiet" href="/">{t.home}</a></div>
      ) : (
        <form method="post" class="fields">
          <p>{t.reportBody}</p>
          <fieldset>
            <legend class="field-title">{t.reportReason}</legend>
            {REPORT_REASONS.map((reason, i) => (
              <label class="radio"><input type="radio" name="reason" value={reason} checked={i === 0} />{reasons[reason]}</label>
            ))}
          </fieldset>
          <div class="field">
            <label for="details">{t.reportDetails}</label>
            <textarea id="details" name="details" rows={3} maxlength={500} />
          </div>
          <button class="button wide">{t.reportSend}</button>
        </form>
      )}
    </section>
  )
}

export const PrivacyView: FC<{ t: Dict }> = ({ t }) => (
  <section class="slip notice">
    <div class="slip-head"><h1>{t.privacyTitle}</h1></div>
    <div class="fields prose">
      {[t.privacyPublic, t.privacyStored, t.privacyQris, t.privacyRequest, t.privacyTracking, t.privacyDelete].map((text) => <p>{text}</p>)}
    </div>
  </section>
)

export const TermsView: FC<{ t: Dict }> = ({ t }) => (
  <section class="slip notice">
    <div class="slip-head"><h1>{t.terms}</h1></div>
    <div class="fields prose">
      {[t.termsService, t.termsRules, t.termsCheck, t.termsLogos].map((text) => <p>{fill(text, { brand: t.brand })}</p>)}
    </div>
  </section>
)
