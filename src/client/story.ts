import type { Dict } from '../shared/i18n/en.ts'
import { BEATS } from '../ui/story.tsx'
import { $, find } from './dom.ts'

const LAST = BEATS.length - 1
const STEPS = (BEATS[LAST]?.step ?? 0) + 1
/** How far a finger travels sideways before it counts as a swipe. */
const SWIPE = 40
const beatIndex = (name: string | undefined): number => BEATS.findIndex((beat) => beat.name === name)

/** Waits for the play button, then plays the story on the first screen in a loop. Tapping a step or swiping sideways plays another step, and past the last one comes the first. */
export function bindStory(t: Dict): { start: () => void; stop: () => void } {
  const story = $('#story-screen', HTMLElement)
  const stage = $('#story-stage', HTMLElement)
  const control = $('#story-control', HTMLElement)
  const parts = (selector: string) => story.querySelectorAll<HTMLElement>(selector)
  const opener = $('#story-play', HTMLElement)
  let at = 0
  let playing = false
  let timer: ReturnType<typeof setTimeout> | undefined
  const box = $('.wa-typed', HTMLElement)
  const letters = [...t.chatForgot]
  let typed = 0
  let keys: ReturnType<typeof setInterval> | undefined

  /** Moves one letter at a time, and ends early enough to see the result. */
  const pressKeys = (): void => {
    clearInterval(keys)
    const beat = BEATS[at]
    if (!playing || !beat?.keys) return
    const by = beat.keys === 'type' ? 1 : -1
    keys = setInterval(() => {
      typed = Math.max(0, Math.min(letters.length, typed + by))
      box.textContent = letters.slice(0, typed).join('')
    }, (beat.ms * 0.75) / letters.length)
  }

  const setPlaying = (on: boolean): void => {
    playing = on
    stage.dataset.state = playing ? 'playing' : 'paused'
    clearTimeout(timer)
    if (playing) timer = setTimeout(() => show((at + 1) % BEATS.length), BEATS[at]?.ms)
    pressKeys()
    for (const icon of control.querySelectorAll<HTMLElement>('[data-icon]')) icon.hidden = icon.dataset.icon !== (playing ? 'pause' : 'play')
    $('.control-label', HTMLElement, control).textContent = playing ? t.pause : t.play
  }

  const show = (index: number): void => {
    const beat = BEATS[index]
    if (!beat) return
    at = index
    opener.hidden = true
    const { name, view, step, tap, theme, picked = [] } = beat
    Object.assign(stage.dataset, { beat: name, view })
    typed = beat.keys === 'erase' ? letters.length : 0
    box.textContent = letters.slice(0, typed).join('')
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
    parts('.story-dots i').forEach((dot, index) => dot.classList.toggle('on', index === step))
    setPlaying(true)
  }
  const showStep = (step: number): void => show(BEATS.findIndex((beat) => beat.step === step))

  opener.addEventListener('click', () => {
    show(0)
    // The button is gone now, so the keyboard moves on to the one that pauses.
    control.focus({ preventScroll: true })
  })
  control.addEventListener('click', () => setPlaying(!playing))
  $('.story-steps', HTMLElement).addEventListener('click', ({ target }) => {
    const step = target instanceof Element ? target.closest<HTMLElement>('[data-step]')?.dataset.step : undefined
    if (step) showStep(Number(step))
  })
  // A real choice shows the picture in that color, and gives time to try the next one.
  $('#story-themes', HTMLElement).addEventListener('change', () => show(LAST))

  let from: { x: number; y: number } | undefined
  story.addEventListener('pointerdown', ({ target, pointerType, isPrimary, clientX: x, clientY: y }) => {
    const inside = target instanceof Element && target.closest('.story-stage, .story-steps')
    from = inside && isPrimary && pointerType !== 'mouse' ? { x, y } : undefined
  })
  // When the browser scrolls the page instead, the pointer is cancelled.
  story.addEventListener('pointercancel', () => { from = undefined })
  story.addEventListener('pointerup', ({ clientX, clientY }) => {
    if (!from) return
    const x = clientX - from.x
    const sideways = Math.abs(x) > SWIPE && Math.abs(x) > Math.abs(clientY - from.y)
    from = undefined
    if (!sideways) return
    const forward = x < 0 !== (document.documentElement.dir === 'rtl')
    showStep(((BEATS[at]?.step ?? 0) + (forward ? 1 : STEPS - 1)) % STEPS)
  })

  return {
    // Coming back to this screen plays it again, but the first time waits for the visitor.
    start: () => { if (opener.hidden) show(0) },
    stop: () => setPlaying(false),
  }
}
