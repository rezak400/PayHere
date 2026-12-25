import type { Dict } from '../shared/i18n/en.ts'
import { LOCALES, type Locale } from '../shared/locales.ts'
import { methodBadge, methodLabel, type PaymentMethod } from '../shared/page.ts'
import { CARD_HEIGHT, CARD_WIDTH } from '../shared/png.ts'
import { qrMatrix } from '../shared/qr.ts'
import type { PayRequest } from '../shared/request.ts'
import { SITE_HOST } from '../shared/site.ts'
import { formatRupiah } from '../shared/text.ts'

const INK = '#2536d9'
const DESK = '#f8d3d7'
const PAPER = '#ffffff'
const TEXT = '#14183a'
const FONT = 'Archivo, "Noto Sans", "Noto Sans Arabic", system-ui, sans-serif'

type Ctx = CanvasRenderingContext2D
type Box = { x: number; y: number; w: number; h: number }

const font = (size: number, weight = 800): string => `${weight} ${size}px ${FONT}`

async function canvas(width: number, height: number, locale: Locale): Promise<Ctx> {
  await document.fonts.load(font(40), 'Aa0').catch(() => undefined)
  const ctx = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')
  ctx.direction = LOCALES[locale].dir
  ctx.textBaseline = 'alphabetic'
  return ctx
}

const toPng = (ctx: Ctx): Promise<Blob> =>
  new Promise((resolve, reject) => ctx.canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png'))

function box(ctx: Ctx, { x, y, w, h }: Box, radius: number | number[], fill: string): void {
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, radius)
  ctx.fill()
}

/** The security-print waves of a bank slip. */
function waves(ctx: Ctx, area: Box): void {
  ctx.save()
  ctx.beginPath()
  ctx.rect(area.x, area.y, area.w, area.h)
  ctx.clip()
  ctx.strokeStyle = 'rgba(255,255,255,.13)'
  ctx.lineWidth = 1.5
  for (let line = 0; line < 12; line++) {
    ctx.beginPath()
    for (let x = 0; x <= area.w; x += 6) {
      const y = area.y + area.h * 0.72 + Math.sin(x / 90 + line * 0.2) * (area.h * 0.05 + line * 10) + Math.cos(x / 210) * 24
      ctx.lineTo(area.x + x, y)
    }
    ctx.stroke()
  }
  ctx.restore()
}

/** Splits at spaces when there are any, and between characters when a word alone is too wide. */
function wrap(ctx: Ctx, text: string, width: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const joined = line ? `${line} ${word}` : word
    if (ctx.measureText(joined).width <= width) { line = joined; continue }
    if (line) lines.push(line)
    line = ''
    for (const char of word) {
      // Closing punctuation may hang past the edge, but it never starts a line.
      if (line && !/[、。，．：）」]/.test(char) && ctx.measureText(line + char).width > width) { lines.push(line); line = '' }
      line += char
    }
  }
  return line ? [...lines, line] : lines
}

type FitOptions = { width: number; sizes: readonly number[]; maxLines: number; height?: number }

function fitLines(ctx: Ctx, text: string, { width, sizes, maxLines, height = Infinity }: FitOptions): { size: number; lines: string[] } {
  for (const size of sizes) {
    ctx.font = font(size)
    const lines = wrap(ctx, text, width)
    if (lines.length <= maxLines && lines.length * size * 1.04 <= height) return { size, lines }
  }
  const size = sizes.at(-1) ?? 40
  const lines = wrap(ctx, text, width).slice(0, maxLines)
  return { size, lines: lines.map((line, i) => (i === maxLines - 1 ? `${line.slice(0, -1)}...` : line)) }
}

function badge(ctx: Ctx, method: PaymentMethod, area: Box): void {
  const { monogram, color } = methodBadge(method)
  box(ctx, area, area.h * 0.16, color)
  ctx.save()
  ctx.fillStyle = PAPER
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = font(area.h * ([0, 0.6, 0.52, 0.43, 0.34][monogram.length] ?? 0.34))
  ctx.fillText(monogram, area.x + area.w / 2, area.y + area.h * 0.54)
  ctx.restore()
}

function qr(ctx: Ctx, text: string, x: number, y: number, side: number): void {
  const matrix = qrMatrix(text)
  // Whole pixels per module keep the edges sharp enough for a phone camera.
  const cell = Math.floor(side / matrix.size)
  const inset = Math.floor((side - cell * matrix.size) / 2)
  ctx.fillStyle = '#000'
  for (let row = 0; row < matrix.size; row++) {
    for (let col = 0; col < matrix.size; col++) {
      if (matrix.dark(row, col)) ctx.fillRect(x + inset + col * cell, y + inset + row * cell, cell, cell)
    }
  }
}

function perforation(ctx: Ctx, from: [number, number], to: [number, number]): void {
  ctx.save()
  ctx.strokeStyle = DESK
  ctx.fillStyle = DESK
  ctx.lineWidth = 6
  ctx.lineCap = 'round'
  ctx.setLineDash([1, 18])
  ctx.beginPath()
  ctx.moveTo(...from)
  ctx.lineTo(...to)
  ctx.stroke()
  for (const [x, y] of [from, to]) {
    ctx.beginPath()
    ctx.arc(x, y, 22, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

const uniqueMethods = (methods: readonly PaymentMethod[]): PaymentMethod[] => [
  ...new Map(methods.map((method) => [methodLabel(method), method])).values(),
]

export type CardInput = {
  text: Pick<Dict, 'payTo' | 'payHere'>
  locale: Locale
  /** The big line on the blue half. A page uses its name and the site itself uses its headline. */
  title: string
  label?: string
  handle: string
  methods: readonly PaymentMethod[]
}

/** The 1200x630 link preview. It never shows an account number. */
export async function drawCard({ text, locale, title, label = text.payTo, handle, methods }: CardInput): Promise<Blob> {
  const ctx = await canvas(CARD_WIDTH, CARD_HEIGHT, locale)
  const rtl = LOCALES[locale].dir === 'rtl'
  const mirror = (x: number, w = 0): number => (rtl ? CARD_WIDTH - x - w : x)
  const slip = { x: 44, y: 44, w: 1112, h: 542 }
  const stub = 720

  ctx.fillStyle = DESK
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  box(ctx, slip, 18, PAPER)
  const head = { x: mirror(slip.x, stub), y: slip.y, w: stub, h: slip.h }
  box(ctx, head, rtl ? [0, 18, 18, 0] : [18, 0, 0, 18], INK)
  waves(ctx, head)
  const tear = mirror(slip.x + stub)
  perforation(ctx, [tear, slip.y], [tear, slip.y + slip.h])

  ctx.textAlign = 'start'
  const left = mirror(96)
  ctx.fillStyle = 'rgba(255,255,255,.82)'
  ctx.font = font(34, 600)
  ctx.fillText(label, left, 130)
  const { size, lines } = fitLines(ctx, title, { width: stub - 110, sizes: [108, 92, 78, 66, 56], maxLines: 3, height: 285 })
  ctx.fillStyle = PAPER
  ctx.font = font(size)
  lines.forEach((line, i) => ctx.fillText(line, left, 160 + size * (0.9 + i * 1.04)))
  ctx.save()
  ctx.direction = 'ltr'
  ctx.textAlign = rtl ? 'right' : 'left'
  let urlSize = 36
  do ctx.font = font(urlSize--, 600)
  while (ctx.measureText(`${SITE_HOST}/${handle}`).width > stub - 100)
  ctx.fillText(handle ? `${SITE_HOST}/${handle}` : SITE_HOST, left, 540)
  ctx.restore()

  const all = uniqueMethods(methods)
  const shown = all.slice(0, all.length > 5 ? 4 : 5)
  const column = slip.x + stub + 44
  shown.forEach((method, i) => {
    const y = 92 + i * 72
    badge(ctx, method, { x: mirror(column, 72), y, w: 72, h: 55 })
    ctx.fillStyle = TEXT
    ctx.font = font(30, 700)
    const name = wrap(ctx, methodLabel(method), 215)[0] ?? ''
    ctx.fillText(name, mirror(column + 92), y + 38)
  })
  if (all.length > shown.length) {
    ctx.fillStyle = INK
    ctx.font = font(32)
    ctx.fillText(`+${all.length - shown.length}`, mirror(column), 92 + shown.length * 72 + 40)
  }
  const button = { x: mirror(column, 304), y: 470, w: 304, h: 78 }
  box(ctx, button, 10, INK)
  ctx.fillStyle = PAPER
  ctx.textAlign = 'center'
  let buttonSize = 36
  do ctx.font = font(buttonSize--)
  while (ctx.measureText(text.payHere).width > 270)
  ctx.fillText(text.payHere, button.x + button.w / 2, 522)
  return toPng(ctx)
}

export type StoryInput = {
  t: Dict
  locale: Locale
  name: string
  handle: string
  url: string
  methods: readonly PaymentMethod[]
  request: PayRequest
}

/** A 1080x1920 image for stories and WhatsApp status. Apps cover the top and bottom 250 px, so those stay empty. */
export async function drawStory({ t, locale, name, handle, url, methods, request }: StoryInput): Promise<Blob> {
  const ctx = await canvas(1080, 1920, locale)
  const rtl = LOCALES[locale].dir === 'rtl'
  const slip = { x: 90, y: 270, w: 900, h: 1380 }
  const start = rtl ? slip.x + slip.w - 64 : slip.x + 64
  const width = slip.w - 128

  ctx.fillStyle = DESK
  ctx.fillRect(0, 0, 1080, 1920)
  box(ctx, slip, 26, PAPER)
  const head = { x: slip.x, y: slip.y, w: slip.w, h: 470 }
  box(ctx, head, [26, 26, 0, 0], INK)
  waves(ctx, head)
  perforation(ctx, [slip.x, head.y + head.h], [slip.x + slip.w, head.y + head.h])

  ctx.textAlign = 'start'
  ctx.fillStyle = 'rgba(255,255,255,.82)'
  ctx.font = font(36, 600)
  ctx.fillText(t.payTo, start, 360)
  const ask = [request.amount && formatRupiah(request.amount), request.note].filter(Boolean)
  const { size, lines } = fitLines(ctx, name, { width, sizes: [112, 96, 80, 66], maxLines: 2 })
  ctx.fillStyle = PAPER
  ctx.font = font(size)
  lines.forEach((line, i) => ctx.fillText(line, start, 385 + size * (0.9 + i * 1.04)))
  if (ask.length) {
    const fitted = fitLines(ctx, ask.join(' · '), { width, sizes: [58, 46, 38], maxLines: 1 })
    ctx.font = font(fitted.size, 700)
    ctx.fillText(fitted.lines[0] ?? '', start, 690)
  }

  qr(ctx, url, 270, 790, 540)
  ctx.fillStyle = TEXT
  ctx.textAlign = 'center'
  ctx.font = font(46)
  ctx.fillText(t.storyScan, 540, 1400)
  ctx.direction = 'ltr'
  ctx.fillStyle = INK
  const address = fitLines(ctx, `${SITE_HOST}/${handle}`, { width, sizes: [42, 36, 30], maxLines: 1 })
  ctx.font = font(address.size, 700)
  ctx.fillText(address.lines[0] ?? '', 540, 1460)

  const shown = uniqueMethods(methods).slice(0, 7)
  const row = shown.length * 98 - 14
  shown.forEach((method, i) => badge(ctx, method, { x: 540 - row / 2 + i * 98, y: 1525, w: 84, h: 64 }))
  return toPng(ctx)
}

/** A plain white image, because bank apps read QR codes from the gallery most reliably that way. */
export async function drawQr({ text, title, caption }: { text: string; title: string; caption: string }): Promise<Blob> {
  const ctx = await canvas(1080, 1300, 'en')
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, 1080, 1300)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#000'
  const { size, lines } = fitLines(ctx, title, { width: 920, sizes: [64, 52, 42], maxLines: 2 })
  ctx.font = font(size)
  lines.forEach((line, i) => ctx.fillText(line, 540, 110 + i * size * 1.1))
  qr(ctx, text, 110, 250, 860)
  const foot = fitLines(ctx, caption, { width: 920, sizes: [42, 34, 28], maxLines: 1 })
  ctx.font = font(foot.size, 700)
  ctx.fillText(foot.lines[0] ?? '', 540, 1220)
  return toPng(ctx)
}
