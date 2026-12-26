import type { Dict } from '../shared/i18n/en.ts'
import type { IconName } from '../ui/icons.tsx'
import { BEATS } from '../ui/story.tsx'
import { $, find } from './dom.ts'

type State = 'playing' | 'paused' | 'ended'

const LAST = BEATS.length - 1
const beatIndex = (name: string | undefined): number => BEATS.findIndex((beat) => beat.name === name)

/** Plays the story on the first screen once. Tapping a step plays it from there, for anyone who reads slower. */
export function bindStory(t: Dict): { start: () => void; stop: () => void } {
  const story = $('#story-screen', HTMLElement)
  const stage = $('#story-stage', HTMLElement)
  const control = $('#story-control', HTMLElement)
  const parts = (selector: string) => story.querySelectorAll<HTMLElement>(selector)
  const looks: Record<State, { icon: IconName; label: string }> = {
    playing: { icon: 'pause', label: t.pause },
    paused: { icon: 'play', label: t.play },
    ended: { icon: 'again', label: t.playAgain },
  }
  let at = 0
  let state: State = 'paused'
  let timer: ReturnType<typeof setTimeout> | undefined

  const setState = (next: State): void => {
    state = next
    stage.dataset.state = state
    clearTimeout(timer)
    if (state === 'playing') timer = setTimeout(() => show(at + 1), BEATS[at]?.ms)
    for (const icon of control.querySelectorAll<HTMLElement>('[data-icon]')) icon.hidden = icon.dataset.icon !== looks[state].icon
    $('.control-label', HTMLElement, control).textContent = looks[state].label
  }

  const show = (index: number, next: State = index === LAST ? 'ended' : 'playing'): void => {
    const beat = BEATS[index]
    if (!beat) return
    at = index
    const { name, view, step, tap, theme, picked = [] } = beat
    Object.assign(stage.dataset, { beat: name, view })
    for (const part of parts('[data-from]')) part.hidden = index < beatIndex(part.dataset.from)
    for (const row of parts('[data-account]')) row.classList.toggle('picked', picked.includes(row.dataset.account ?? ''))
    parts('.count').forEach((label, count) => label.classList.toggle('on', count === picked.length))
    // A finger that stays on its target keeps moving, because its class does not change.
    for (const finger of parts('.finger')) finger.classList.toggle('tap', finger.dataset.target === tap)
    for (const part of parts('[data-demo-theme]')) {
      if (theme) part.dataset.theme = theme
      else delete part.dataset.theme
    }
    find('.story-steps [aria-current]')?.removeAttribute('aria-current')
    find(`.story-steps [data-step="${step}"]`)?.setAttribute('aria-current', 'step')
    setState(next)
  }

  control.addEventListener('click', () => {
    if (state === 'playing') setState('paused')
    else if (state === 'paused') setState('playing')
    else show(0)
  })
  $('.story-steps', HTMLElement).addEventListener('click', ({ target }) => {
    const step = target instanceof Element ? target.closest<HTMLElement>('[data-step]')?.dataset.step : undefined
    if (step) show(BEATS.findIndex((beat) => beat.step === Number(step)))
  })
  // A real choice ends the demonstration, so the app keeps the color that was tapped.
  $('#story-themes', HTMLElement).addEventListener('change', () => show(LAST))

  return {
    // Without motion, this moment shows both the question and the answer.
    start: () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? show(beatIndex('thanks'), 'ended') : show(0)),
    stop: () => setState('paused'),
  }
}
