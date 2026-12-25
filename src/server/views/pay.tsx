import type { FC } from 'hono/jsx'
import type { Dict } from '../../shared/i18n/en.ts'
import type { Page } from '../../shared/page.ts'
import { pageUrl, requestedMethods, type PayRequest } from '../../shared/request.ts'
import { Icon } from '../../ui/icons.tsx'
import { ImageDialog } from '../../ui/share-dialog.tsx'
import { Slip } from '../../ui/slip.tsx'

export const PayView: FC<{ t: Dict; page: Page; request: PayRequest; origin: string }> = ({ t, page, request, origin }) => {
  const { methods: selection, ...ask } = request
  return (
    <div class="pay">
      <section id="owner" class="owner" hidden>
        <h2>{t.liveTitle}</h2>
        <p>{t.keepLink}</p>
        <button type="button" class="button wide" id="owner-copy">
          <span class="copy-idle"><Icon name="copy" />{t.copyEditLink}</span>
          <span class="copy-done" hidden><Icon name="check" />{t.linkCopied}</span>
        </button>
      </section>
      <div id="payer">
        <Slip t={t} page={{ ...page, methods: requestedMethods(page.methods, request) }} request={request} />
        {selection && <p class="pay-links"><a href={pageUrl(origin, page.handle, ask)}>{t.showAll}</a></p>}
        <a class="button quiet wide js-only" href="#pick"><Icon name="share" />{t.share}</a>
        <p class="pay-links">
          <a href="/">{t.makeYours}</a>
          <a href={`/${page.handle}/report`} rel="nofollow">{t.report}</a>
        </p>
      </div>
      <div id="picker" hidden />
      <p class="pay-links" id="owner-links" hidden>
        <a href="#view">{t.viewAsPayer}</a>
        <a href={`/${page.handle}/edit`}>{t.editPage}</a>
      </p>
      <dialog id="share" class="sheet" aria-labelledby="share-title" />
      <ImageDialog t={t} />
    </div>
  )
}
