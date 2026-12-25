import type { FC } from 'hono/jsx'
import { fill } from '../shared/i18n/fill.ts'
import type { Dict } from '../shared/i18n/en.ts'
import type { Page } from '../shared/page.ts'
import { pageUrl, type PayRequest } from '../shared/request.ts'
import { embedHtml, embedMarkdown, requestTitle, shareTargets } from '../shared/share.ts'
import { Icon } from './icons.tsx'

export const DialogHead: FC<{ t: Dict; id: string; title: string }> = ({ t, id, title }) => (
  <div class="dialog-head">
    {/* Opening on the title keeps the close button from looking pressed. */}
    <h2 id={id} tabindex={-1} autofocus>{title}</h2>
    <button type="button" class="icon-button" data-close aria-label={t.close}><Icon name="close" /></button>
  </div>
)

const Snippet: FC<{ t: Dict; title: string; code: string }> = ({ t, title, code }) => (
  <div class="snippet">
    <span class="label">{title}</span>
    <button type="button" class="text-button" data-copy={code} aria-label={`${t.copy}: ${title}`}>
      <span class="copy-idle">{t.copy}</span><span class="copy-done" hidden>{t.copied}</span>
    </button>
    <code dir="ltr" tabindex={0}>{code}</code>
  </div>
)

/** Everything beyond the WhatsApp button, for the same accounts, amount and note. */
export const ShareSheet: FC<{ t: Dict; page: Page; request: PayRequest; origin: string; canShare: boolean }> = ({ t, page, request, origin, canShare }) => {
  const url = pageUrl(origin, page.handle, request)
  const home = pageUrl(origin, page.handle)
  const pay = fill(t.titlePay, { name: page.name })
  return (
    <>
      <DialogHead t={t} id="share-title" title={t.more} />
      <p class="share-url" dir="ltr">{url.replace(/^https?:\/\//, '')}</p>
      <div class="actions">
        <button type="button" class="button wide" data-copy={url}>
          <span class="copy-idle"><Icon name="copy" />{t.copyLink}</span>
          <span class="copy-done" hidden><Icon name="check" />{t.linkCopied}</span>
        </button>
        {canShare && <button type="button" class="button quiet wide" id="native-share"><Icon name="share" />{t.shareVia}</button>}
      </div>
      <ul class="chips">
        {shareTargets(requestTitle(t, page.name, request), url).map((target) => (
          <li><a class="chip" href={target.href} target="_blank" rel="noopener noreferrer">{target.label}</a></li>
        ))}
      </ul>
      <div class="tiles">
        <button type="button" class="tile" data-image="story"><Icon name="image" />{t.storyImage}</button>
        <button type="button" class="tile" data-image="qr"><Icon name="qr" />{t.pageQr}</button>
      </div>
      <details class="embed">
        <summary>{t.embedTitle}</summary>
        <img src={`/${page.handle}/badge.svg`} alt={pay} height="28" />
        <Snippet t={t} title={t.htmlButton} code={embedHtml(pay, home)} />
        <Snippet t={t} title={t.markdownBadge} code={embedMarkdown(pay, home, `${home}/badge.svg`)} />
      </details>
    </>
  )
}

export const ImageDialog: FC<{ t: Dict }> = ({ t }) => (
  <dialog id="image" class="sheet" aria-labelledby="image-title">
    <DialogHead t={t} id="image-title" title="" />
    <img id="image-preview" alt="" />
    <p class="hint center">{t.holdToSave}</p>
    <div class="actions">
      <button type="button" class="button wide" id="image-share" hidden><Icon name="share" />{t.shareVia}</button>
      <a class="button quiet wide" id="image-download" download=""><Icon name="download" />{t.download}</a>
    </div>
  </dialog>
)
