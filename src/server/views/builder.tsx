import type { FC } from 'hono/jsx'
import { fill } from '../../shared/i18n/fill.ts'
import type { Dict } from '../../shared/i18n/en.ts'
import { LOCALES, localeCodes, type Locale } from '../../shared/locales.ts'
import { MAX_NAME, type Page } from '../../shared/page.ts'
import { HANDLE_MAX } from '../../shared/handle.ts'
import { SITE_HOST } from '../../shared/site.ts'
import { examplePage } from '../../ui/example.ts'
import { Icon } from '../../ui/icons.tsx'
import { DialogHead } from '../../ui/share-dialog.tsx'
import { Slip } from '../../ui/slip.tsx'

const Builder: FC<{ t: Dict; locale: Locale; page?: Page }> = ({ t, locale, page }) => (
  <>
    <form id="builder" class="slip form" novalidate autocomplete="off">
      <div class="slip-head"><h2>{page ? t.editTitle : t.buildTitle}</h2></div>
      <div class="fields">
        <div class="field">
          <label for="name">{t.nameLabel}</label>
          <input id="name" class="big" autocomplete="name" maxlength={MAX_NAME} placeholder={examplePage.name} value={page?.name} aria-describedby="name-error" />
          <p class="error" id="name-error" />
        </div>
        {page ? (
          <p class="slip-link" dir="ltr">{SITE_HOST}/<b>{page.handle}</b></p>
        ) : (
          <div class="field">
            <label for="handle">{t.handleLabel}</label>
            <div class="prefixed" dir="ltr">
              <span aria-hidden="true">{SITE_HOST}/</span>
              <input id="handle" autocapitalize="none" spellcheck={false} maxlength={HANDLE_MAX} placeholder="rina" aria-describedby="handle-status handle-error" />
            </div>
            <p class="hint" id="handle-status" role="status">{t.handleHint}</p>
            <p class="error" id="handle-error" />
          </div>
        )}
        <div class="field">
          <h3 class="field-title">{t.methodsLabel}</h3>
          <ul id="methods" class="method-rows" />
          <p class="hint" id="methods-empty">{t.methodsEmpty}</p>
          <button type="button" class="button quiet wide add" id="add-method" aria-describedby="methods-error"><Icon name="plus" />{t.addMethod}</button>
          <p class="error" id="methods-error" />
        </div>
        <div class="field inline">
          <label for="locale">{t.pageLocale}</label>
          <select id="locale">
            {localeCodes.map((code) => <option value={code} selected={code === (page?.locale ?? locale)}>{LOCALES[code].name}</option>)}
          </select>
        </div>
      </div>
    </form>
    <div class="publish">
      <p class="error" id="form-error" role="alert" />
      <button type="submit" form="builder" class="button wide large" id="publish">{page ? t.saveChanges : t.publish}</button>
      {page && (
        <div class="publish-more">
          <a class="text-button" href={`/${page.handle}`}>{t.view}</a>
          <button type="button" class="text-button danger" data-open="delete">{t.deletePage}</button>
        </div>
      )}
    </div>
    <section class="preview" aria-labelledby="preview-title">
      <h2 class="preview-title" id="preview-title">{page ? t.preview : t.example}</h2>
      <div id="preview"><Slip t={t} page={page ?? examplePage} preview /></div>
    </section>
    <dialog id="picker" class="sheet" aria-labelledby="picker-title" />
    {page && (
      <dialog id="delete" class="sheet" aria-labelledby="delete-title">
        <DialogHead t={t} id="delete-title" title={t.deletePage} />
        <p>{fill(t.deleteConfirm, { handle: page.handle })}</p>
        <div class="actions">
          <button type="button" class="button danger wide" id="delete-yes">{t.deleteYes}</button>
          <button type="button" class="button quiet wide" data-close>{t.cancel}</button>
        </div>
      </dialog>
    )}
  </>
)

export const HomeView: FC<{ t: Dict; locale: Locale }> = ({ t, locale }) => (
  <>
    <nav id="mine" class="mine" aria-label={t.yourPages} hidden />
    <div class="workbench">
      <section class="hero">
        <div class="chat" aria-hidden="true">
          <p class="bubble them">{t.chatQuestion}</p>
          <p class="bubble me" dir="ltr">{SITE_HOST}/rina</p>
        </div>
        <h1>{t.heroTitle}</h1>
        <p class="lead">{t.heroBody}</p>
      </section>
      <Builder t={t} locale={locale} />
    </div>
  </>
)

export const EditView: FC<{ t: Dict; locale: Locale; page: Page }> = ({ t, locale, page }) => (
  <>
    <section id="locked" class="slip notice" hidden>
      <div class="slip-head"><h1>{t.editLocked}</h1></div>
      <form id="unlock" class="fields" novalidate>
        <p>{t.editLockedBody}</p>
        <div class="field">
          <label for="edit-link">{t.editLinkLabel}</label>
          <input id="edit-link" dir="ltr" autocomplete="off" autocapitalize="none" spellcheck={false} aria-describedby="unlock-error" />
          <p class="error" id="unlock-error" role="alert" />
        </div>
        <button class="button wide">{t.unlock}</button>
      </form>
    </section>
    <div class="workbench editing" id="workbench" hidden><Builder t={t} locale={locale} page={page} /></div>
    <noscript><p class="notice">{t.editLocked}</p></noscript>
  </>
)
