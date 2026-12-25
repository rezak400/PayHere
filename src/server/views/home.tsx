import type { FC } from 'hono/jsx'
import type { Dict } from '../../shared/i18n/en.ts'
import { MAX_NAME } from '../../shared/page.ts'
import { shareText } from '../../shared/share.ts'
import { DialogHead } from '../../ui/dialog.tsx'
import { examplePage } from '../../ui/example.ts'
import { Icon } from '../../ui/icons.tsx'
import { Message } from '../../ui/message.tsx'
import { optionGroups, OptionGrid } from '../../ui/options.tsx'
import { ThemePicker } from '../../ui/theme-picker.tsx'

/** The script shows one of three screens: the welcome, the saved accounts, or the form that edits them. */
export const HomeView: FC<{ t: Dict }> = ({ t }) => (
  <>
    <div id="chooser-screen" class="workbench" hidden />
    <div id="start-screen" class="workbench">
      <section class="hero">
        <h1>{t.heroTitle.split(/(?<=[.。])\s*/).filter(Boolean).map((sentence) => <span>{sentence} </span>)}</h1>
        <p class="lead">{t.heroBody}</p>
        <p class="promise"><Icon name="lock" />{t.onlyHere}</p>
      </section>
      <section class="slip form" aria-labelledby="start-title">
        <div class="slip-head"><h2 id="start-title">{t.startTitle}</h2></div>
        <div class="fields start">
          <OptionGrid options={optionGroups(t).popular} />
          <button type="button" class="button quiet wide" id="start-more">{t.otherAccounts}</button>
          <p class="hint center">{t.noPin} <a href="/privacy">{t.dataLink}</a></p>
          <noscript><p class="error">{t.needsScript}</p></noscript>
        </div>
      </section>
      <section class="preview" aria-labelledby="example-title">
        <h2 class="preview-title" id="example-title">{t.example}</h2>
        <div class="chat intro">
          <p class="bubble them">{t.chatQuestion}</p>
          <Message text={shareText(t, examplePage, {})} />
        </div>
      </section>
    </div>
    <div id="form-screen" class="workbench" hidden>
      <form id="builder" class="slip form" novalidate autocomplete="off">
        <div class="slip-head"><h1>{t.editAccounts}</h1></div>
        <div class="fields">
          <div class="field">
            <label for="name">{t.nameLabel}</label>
            <input id="name" class="big" autocomplete="name" maxlength={MAX_NAME} placeholder={examplePage.name} aria-describedby="name-error" />
            <p class="error" id="name-error" />
          </div>
          <div class="field">
            <h3 class="field-title">{t.methodsLabel}</h3>
            <ul id="methods" class="method-rows" />
            <p class="hint" id="methods-empty">{t.methodsEmpty}</p>
            <button type="button" class="button quiet wide add" id="add-method" aria-describedby="methods-error"><Icon name="plus" />{t.addMethod}</button>
            <p class="error" id="methods-error" />
          </div>
        </div>
      </form>
      <div class="publish">
        <p class="error" id="form-error" role="alert" />
        <button type="submit" form="builder" class="button wide large" id="save">{t.saveAccounts}</button>
        <p class="hint center">{t.onlyHere}</p>
        <div class="publish-more">
          <button type="button" class="text-button" id="cancel-edit">{t.cancel}</button>
          <button type="button" class="text-button danger" data-open="delete">{t.deleteAll}</button>
        </div>
      </div>
      <section class="preview" id="preview-section" aria-labelledby="preview-title">
        <h2 class="preview-title" id="preview-title">{t.preview}</h2>
        <div class="chat" id="preview" />
      </section>
    </div>
    <dialog id="picker" class="sheet" aria-labelledby="picker-title" />
    <dialog id="delete" class="sheet" aria-labelledby="delete-title">
      <DialogHead t={t} id="delete-title" title={t.deleteAll} />
      <p>{t.deleteAllConfirm}</p>
      <div class="actions">
        <button type="button" class="button danger wide" id="delete-yes">{t.deleteYes}</button>
        <button type="button" class="button quiet wide" data-close>{t.cancel}</button>
      </div>
    </dialog>
    <dialog id="theme" class="sheet" aria-labelledby="theme-title">
      <DialogHead t={t} id="theme-title" title={t.theme} />
      <p class="hint">{t.themeHint}</p>
      <ThemePicker t={t} name="theme" />
    </dialog>
    <dialog id="image" class="sheet" aria-labelledby="image-title">
      <DialogHead t={t} id="image-title" title={t.image} />
      <img id="image-preview" alt="" />
      <ThemePicker t={t} name="image-theme" compact />
      <p class="hint center">{t.holdToSave}</p>
      <div class="actions">
        <button type="button" class="button wide" id="image-share" hidden><Icon name="share" />{t.shareImage}</button>
        <a class="button quiet wide" id="image-download" download="rekening.png"><Icon name="download" />{t.download}</a>
      </div>
    </dialog>
  </>
)
