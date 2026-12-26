import type { FC } from 'hono/jsx'
import type { Dict } from '../../shared/i18n/en.ts'
import { MAX_NAME } from '../../shared/page.ts'
import { DialogHead } from '../../ui/dialog.tsx'
import { examplePage } from '../../ui/example.ts'
import { Icon } from '../../ui/icons.tsx'
import { optionGroups, OptionGrid } from '../../ui/options.tsx'
import { StoryStage, StorySteps, StoryThemes } from '../../ui/story.tsx'
import { ThemePicker } from '../../ui/theme-picker.tsx'

/** The script shows one of four screens: the story and the first account for a new visitor, then the saved accounts and the form that edits them. */
export const HomeView: FC<{ t: Dict }> = ({ t }) => (
  <>
    <div id="chooser-screen" class="workbench" hidden />
    <div id="story-screen" class="workbench story">
      <section class="hero">
        <h1>{t.storyTitle.split(/(?<=[?？؟])\s*/).map((sentence) => <span>{sentence} </span>)}</h1>
      </section>
      <div class="story-stage">
        <StoryStage t={t} />
        <StoryThemes t={t} />
        <button type="button" class="story-play" id="story-play"><span class="button large"><Icon name="play" />{t.playDemo}</span></button>
        <button type="button" class="story-control" id="story-control">
          {(['pause', 'play'] as const).map((name) => <span data-icon={name} hidden={name !== 'pause'}><Icon name={name} /></span>)}
          <span class="control-label">{t.pause}</span>
        </button>
        <p class="story-dots" aria-hidden="true"><i class="on" /><i /><i /><i /></p>
      </div>
      <StorySteps t={t} />
      <div class="story-go">
        <a class="button wide large" id="story-start" href="#start">{t.storyStart}</a>
        <noscript><p class="error">{t.needsScript}</p></noscript>
      </div>
      <p class="story-once">{t.storyOnce}</p>
    </div>
    <div id="start-screen" class="workbench single" hidden>
      <section class="slip form" aria-labelledby="start-title">
        <div class="slip-head"><h1 id="start-title">{t.startTitle}</h1></div>
        <div class="fields start">
          <OptionGrid options={optionGroups(t).popular} />
          <button type="button" class="button quiet wide" id="start-more"><Icon name="search" />{t.otherAccounts}</button>
          <p class="hint promise"><Icon name="lock" /><span>{t.onlyHere} {t.noPin} <a href="/privacy">{t.dataLink}</a></span></p>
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
      <label class="choice with-text">
        <input type="checkbox" id="image-text" checked />
        <span class="choice-text"><b>{t.withText}</b><span class="hint">{t.withTextHint}</span></span>
      </label>
      <div class="actions">
        <button type="button" class="button wide" id="image-share" hidden><Icon name="share" />{t.shareImage}</button>
        <a class="button quiet wide" id="image-download" download="rekening.png"><Icon name="download" />{t.download}</a>
      </div>
    </dialog>
  </>
)
