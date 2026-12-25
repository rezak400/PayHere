import type { Dict } from '../shared/i18n/en.ts'
import { LOCALES, type Locale } from '../shared/locales.ts'
import { methodBadge, methodLabel, type Page, type PaymentMethod } from '../shared/page.ts'
import { accountProvider } from '../shared/providers.ts'
import { qrMatrix } from '../shared/qr.ts'
import { parseQris } from '../shared/qris.ts'
import type { PayRequest } from '../shared/share.ts'
import { SITE_HOST } from '../shared/site.ts'
import { fill } from '../shared/i18n/fill.ts'
import { formatRupiah, groupDigits } from '../shared/text.ts'

const CARD_WIDTH = 1200
const CARD_HEIGHT = 630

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
  text: Pick<Dict, 'payHere'>
  locale: Locale
  /** The big line on the blue half. */
  title: string
  label: string
  methods: readonly PaymentMethod[]
}

/** The 1200x630 link preview that `npm run brand` saves in public/og. */
export async function drawCard({ text, locale, title, label, methods }: CardInput): Promise<Blob> {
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
  ctx.font = font(36, 600)
  ctx.fillText(SITE_HOST, left, 540)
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

type Row = { method: PaymentMethod; height: number }

const rowHeight = (method: PaymentMethod): number => (method.kind === 'qris' ? 720 : 236)

/**
 * The image people send: every chosen account written out, with a scannable QRIS code.
 * It grows with the number of accounts, because chat apps show tall images well.
 */
export async function drawSlip({ t, locale, page, request }: { t: Dict; locale: Locale; page: Page; request: PayRequest }): Promise<Blob> {
  const rows: Row[] = page.methods.map((method) => ({ method, height: rowHeight(method) }))
  const slip = { x: 60, y: 60, w: 960, h: 0 }
  const headHeight = request.amount || request.note ? 420 : 320
  slip.h = headHeight + rows.reduce((sum, { height }) => sum + height, 0) + 110
  const ctx = await canvas(1080, slip.h + 120, locale)
  const rtl = LOCALES[locale].dir === 'rtl'
  const start = rtl ? slip.x + slip.w - 60 : slip.x + 60
  const width = slip.w - 120
  const mirror = (x: number, w: number): number => (rtl ? start - x - w : start + x)

  ctx.fillStyle = DESK
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  box(ctx, slip, 26, PAPER)
  const head = { x: slip.x, y: slip.y, w: slip.w, h: headHeight }
  box(ctx, head, [26, 26, 0, 0], INK)
  waves(ctx, head)

  ctx.textAlign = 'start'
  ctx.fillStyle = 'rgba(255,255,255,.82)'
  ctx.font = font(34, 600)
  ctx.fillText(t.payTo, start, slip.y + 78)
  const title = fitLines(ctx, page.name, { width, sizes: [100, 84, 70, 58], maxLines: 2, height: 200 })
  ctx.fillStyle = PAPER
  ctx.font = font(title.size)
  title.lines.forEach((line, i) => ctx.fillText(line, start, slip.y + 96 + title.size * (0.9 + i * 1.04)))
  const ask = [request.amount && formatRupiah(request.amount), request.note].filter(Boolean).join(' · ')
  if (ask) {
    const fitted = fitLines(ctx, ask, { width, sizes: [54, 44, 36], maxLines: 1 })
    ctx.font = font(fitted.size, 700)
    ctx.fillText(fitted.lines[0] ?? '', start, slip.y + headHeight - 44)
  }

  let y = slip.y + headHeight
  /** Numbers and addresses read left to right in every language. */
  const plain = (text: string, x: number, top: number, sizes: readonly number[]): void => {
    ctx.save()
    ctx.direction = 'ltr'
    ctx.textAlign = rtl ? 'right' : 'left'
    const fitted = fitLines(ctx, text, { width, sizes, maxLines: 1 })
    ctx.font = font(fitted.size)
    ctx.fillText(fitted.lines[0] ?? '', x, top)
    ctx.restore()
  }
  rows.forEach(({ method, height }, index) => {
    if (index) {
      ctx.fillStyle = '#d3d7f3'
      ctx.fillRect(slip.x, y, slip.w, 2)
    }
    badge(ctx, method, { x: mirror(0, 84), y: y + 32, w: 84, h: 60 })
    ctx.fillStyle = TEXT
    ctx.font = font(36, 700)
    const code = method.kind === 'account' ? accountProvider(method.provider).code : ''
    ctx.fillText(methodLabel(method) + (code ? ` · ${fill(t.bankCode, { code })}` : ''), mirror(108, 0), y + 75)
    switch (method.kind) {
      case 'account':
        plain(groupDigits(method.number).join(' '), start, y + 156, [60, 52, 44])
        ctx.font = font(32, 600)
        ctx.fillText(wrap(ctx, method.holder, width)[0] ?? '', start, y + 204)
        break
      case 'link':
        plain(method.url.replace('https://', ''), start, y + 160, [48, 40, 32, 24])
        break
      case 'qris': {
        const qris = parseQris(method.payload)
        qr(ctx, method.payload, 540 - 260, y + 116, 520)
        ctx.save()
        ctx.textAlign = 'center'
        ctx.font = font(32, 700)
        ctx.fillText(qris.ok ? qris.value.merchant : '', 540, y + 684)
        ctx.restore()
      }
    }
    y += height
  })
  ctx.fillStyle = '#eef0ff'
  ctx.fillRect(slip.x, y, slip.w, 2)
  ctx.fillStyle = '#565b7c'
  ctx.textAlign = 'center'
  const foot = fitLines(ctx, t.checkName, { width, sizes: [30, 26, 22], maxLines: 1 })
  ctx.font = font(foot.size, 600)
  ctx.fillText(foot.lines[0] ?? '', 540, y + 66)
  return toPng(ctx)
}
