import type { FC } from 'hono/jsx'
import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import { methodBadge, methodLabel, type AccountMethod, type LinkMethod, type Page, type PaymentMethod, type QrisMethod } from '../shared/page.ts'
import { accountProvider } from '../shared/providers.ts'
import { qrMatrix, qrPath } from '../shared/qr.ts'
import { parseQris } from '../shared/qris.ts'
import type { PayRequest } from '../shared/request.ts'
import { SITE_HOST } from '../shared/site.ts'
import { formatRupiah, groupDigits } from '../shared/text.ts'
import { Badge } from './badge.tsx'
import { Icon } from './icons.tsx'

export const QrSvg: FC<{ text: string; label: string }> = ({ text, label }) => {
  const matrix = qrMatrix(text)
  const side = matrix.size + 8
  return (
    <svg class="qr" viewBox={`-4 -4 ${side} ${side}`} role="img" aria-label={label} shape-rendering="crispEdges">
      <rect x="-4" y="-4" width={side} height={side} fill="#fff" />
      <path d={qrPath(matrix)} fill="#000" />
    </svg>
  )
}

const CopyButton: FC<{ t: Dict; value: string; label: string }> = ({ t, value, label }) => (
  <button type="button" class="copy" data-copy={value} aria-label={label}>
    <span class="copy-idle"><Icon name="copy" />{t.copy}</span>
    <span class="copy-done" hidden><Icon name="check" />{t.copied}</span>
  </button>
)

// Gaps between digit groups are margins, not spaces, so selecting by hand still copies digits only.
const Digits: FC<{ value: string }> = ({ value }) => (
  <span class={value.length > 10 ? 'digits long' : 'digits'} dir="ltr">{groupDigits(value).map((group) => <span>{group}</span>)}</span>
)

const LineHead: FC<{ method: PaymentMethod; title: string; detail?: string | undefined }> = ({ method, title, detail }) => (
  <div class="line-head">
    <Badge {...methodBadge(method)} />
    <h2 class="line-title"><bdi>{title}</bdi></h2>
    {detail && <span class="line-detail">{detail}</span>}
  </div>
)

const AccountLine: FC<{ t: Dict; method: AccountMethod }> = ({ t, method }) => {
  const label = methodLabel(method)
  const { code } = accountProvider(method.provider)
  return (
    <>
      <LineHead method={method} title={label} detail={code && fill(t.bankCode, { code })} />
      <div class="copy-row">
        <Digits value={method.number} />
        <CopyButton t={t} value={method.number} label={fill(t.copyNumber, { provider: label })} />
      </div>
      <p class="holder"><span class="label">{t.holder}</span> <bdi>{method.holder}</bdi></p>
    </>
  )
}

const LinkLine: FC<{ t: Dict; method: LinkMethod }> = ({ t, method }) => {
  const url = new URL(method.url)
  return (
    <>
      <LineHead method={method} title={methodLabel(method)} />
      <p class="holder" dir="ltr">{url.host + url.pathname}</p>
      <a class="button wide" href={method.url} target="_blank" rel="noopener noreferrer nofollow">
        {fill(t.openLink, { provider: methodLabel(method) })}<Icon name="open" />
      </a>
    </>
  )
}

const QrisLine: FC<{ t: Dict; method: QrisMethod }> = ({ t, method }) => {
  const parsed = parseQris(method.payload)
  const merchant = parsed.ok ? parsed.value.merchant : ''
  return (
    <>
      <LineHead method={method} title={merchant} />
      <QrSvg text={method.payload} label={`QRIS ${merchant}`} />
      <p class="hint">{t.qrisHint}</p>
      <button type="button" class="button wide quiet js-only" data-save-qris={method.payload} data-merchant={merchant}>
        <Icon name="download" />{t.saveQr}
      </button>
    </>
  )
}

const Line: FC<{ t: Dict; method: PaymentMethod }> = ({ t, method }) => {
  switch (method.kind) {
    case 'account': return <AccountLine t={t} method={method} />
    case 'link': return <LinkLine t={t} method={method} />
    case 'qris': return <QrisLine t={t} method={method} />
  }
}

export type SlipPage = Pick<Page, 'name' | 'methods'> & { handle: string }

/** The payment slip. The server renders it on a pay page and the builder renders it as the live preview. */
export const Slip: FC<{ t: Dict; page: SlipPage; request?: PayRequest; preview?: boolean }> = ({ t, page, request = {}, preview }) => {
  const Name = preview ? 'p' : 'h1'
  const long = page.name.length > 18
  return (
    <article class="slip">
      <header class="slip-head">
        <p class="label">{t.payTo}</p>
        <Name class={long ? 'slip-name long' : 'slip-name'}><bdi>{page.name}</bdi></Name>
        <p class="slip-url" dir="ltr">{SITE_HOST}/{page.handle}</p>
      </header>
      {(request.amount || request.note) && (
        <section class="ask">
          {request.note && <p class="ask-note"><span class="label">{t.forLabel}</span> <bdi>{request.note}</bdi></p>}
          {request.amount && (
            <>
              <span class="label">{t.amount}</span>
              <div class="copy-row">
                <span class="digits ask-amount" dir="ltr">{formatRupiah(request.amount)}</span>
                <CopyButton t={t} value={String(request.amount)} label={t.copyAmount} />
              </div>
            </>
          )}
        </section>
      )}
      <ul class="lines">{page.methods.map((method) => <li class="line"><Line t={t} method={method} /></li>)}</ul>
      <p class="slip-foot"><Icon name="check" />{t.checkName}</p>
    </article>
  )
}
