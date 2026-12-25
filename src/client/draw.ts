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
import { palette } from './theme.ts'

const CARD_WIDTH = 1200
const CARD_HEIGHT = 630

/** Text on the colored parts, and the card under logos and QR codes. Both stay white in every theme. */
const WHITE = '#ffffff'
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

function initials(ctx: Ctx, method: PaymentMethod, area: Box): void {
  const { monogram, color } = methodBadge(method)
  box(ctx, area, area.h * 0.16, color)
  ctx.save()
  ctx.fillStyle = WHITE
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = font(area.h * ([0, 0.6, 0.52, 0.43, 0.34][monogram.length] ?? 0.34))
  ctx.fillText(monogram, area.x + area.w / 2, area.y + area.h * 0.54)
  ctx.restore()
}

async function loadLogo(name: string): Promise<HTMLImageElement | undefined> {
  const image = new Image()
  image.src = `/logos/${name}.svg`
  return image.decode().then(() => image, () => undefined)
}

/** The logo on a white card, or the initials when there is no logo to show. */
async function badge(ctx: Ctx, method: PaymentMethod, area: Box, border: string): Promise<void> {
  const { logo } = methodBadge(method)
  const image = logo ? await loadLogo(logo) : undefined
  if (!image) return initials(ctx, method, area)
  box(ctx, area, area.h * 0.16, WHITE)
  ctx.strokeStyle = border
  ctx.lineWidth = 2
  ctx.stroke()
  const scale = Math.min((area.w * 0.84) / image.naturalWidth, (area.h * 0.76) / image.naturalHeight)
  const [w, h] = [image.naturalWidth * scale, image.naturalHeight * scale]
  ctx.drawImage(image, area.x + (area.w - w) / 2, area.y + (area.h - h) / 2, w, h)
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

function perforation(ctx: Ctx, color: string, from: [number, number], to: [number, number]): void {
  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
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

/** The 1200x630 link preview that `npm run brand` saves in public/og. It shows initials, so no company seems to endorse the app. */
export async function drawCard({ text, locale, title, label, methods }: CardInput): Promise<Blob> {
  const ctx = await canvas(CARD_WIDTH, CARD_HEIGHT, locale)
  const color = palette()
  const rtl = LOCALES[locale].dir === 'rtl'
  const mirror = (x: number, w = 0): number => (rtl ? CARD_WIDTH - x - w : x)
  const slip = { x: 44, y: 44, w: 1112, h: 542 }
  const stub = 720

  ctx.fillStyle = color.desk
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  box(ctx, slip, 18, color.paper)
  const head = { x: mirror(slip.x, stub), y: slip.y, w: stub, h: slip.h }
  box(ctx, head, rtl ? [0, 18, 18, 0] : [18, 0, 0, 18], color.accent)
  waves(ctx, head)
  const tear = mirror(slip.x + stub)
  perforation(ctx, color.desk, [tear, slip.y], [tear, slip.y + slip.h])

  ctx.textAlign = 'start'
  const left = mirror(96)
  ctx.fillStyle = 'rgba(255,255,255,.82)'
  ctx.font = font(34, 600)
  ctx.fillText(label, left, 130)
  const { size, lines } = fitLines(ctx, title, { width: stub - 110, sizes: [108, 92, 78, 66, 56], maxLines: 3, height: 285 })
  ctx.fillStyle = WHITE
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
    initials(ctx, method, { x: mirror(column, 72), y, w: 72, h: 55 })
    ctx.fillStyle = color.text
    ctx.font = font(30, 700)
    const name = wrap(ctx, methodLabel(method), 215)[0] ?? ''
    ctx.fillText(name, mirror(column + 92), y + 38)
  })
  if (all.length > shown.length) {
    ctx.fillStyle = color.accent
    ctx.font = font(32)
    ctx.fillText(`+${all.length - shown.length}`, mirror(column), 92 + shown.length * 72 + 40)
  }
  const button = { x: mirror(column, 304), y: 470, w: 304, h: 78 }
  box(ctx, button, 10, color.accent)
  ctx.fillStyle = WHITE
  ctx.textAlign = 'center'
  let buttonSize = 36
  do ctx.font = font(buttonSize--)
  while (ctx.measureText(text.payHere).width > 270)
  ctx.fillText(text.payHere, button.x + button.w / 2, 522)
  return toPng(ctx)
}

const TILE = { w: 176, h: 112 }
const QR_CARD = 584
const rowHeight = (method: PaymentMethod): number => (method.kind === 'qris' ? 192 + QR_CARD + 40 : 208)

/**
 * The image people send: every chosen account written out, with a scannable QRIS code.
 * It grows with the number of accounts, because chat apps show tall images well.
 */
export async function drawSlip({ t, locale, page, request }: { t: Dict; locale: Locale; page: Page; request: PayRequest }): Promise<Blob> {
  const color = palette()
  const slip = { x: 60, y: 60, w: 960, h: 0 }
  const headHeight = request.amount || request.note ? 420 : 320
  slip.h = headHeight + page.methods.reduce((sum, method) => sum + rowHeight(method), 0) + 110
  const ctx = await canvas(1080, slip.h + 120, locale)
  const rtl = LOCALES[locale].dir === 'rtl'
  const width = slip.w - 120
  /** The start edge of something `x` pixels into the slip, from the side the language starts on. */
  const at = (x: number, w = 0): number => (rtl ? slip.x + slip.w - 60 - x - w : slip.x + 60 + x)
  const write = (text: string, x: number, y: number, fit: FitOptions, weight = 800): void => {
    const { size, lines } = fitLines(ctx, text, fit)
    ctx.font = font(size, weight)
    lines.forEach((line, i) => ctx.fillText(line, at(x), y + (i - (lines.length - 1) / 2) * size * 1.15))
  }

  ctx.fillStyle = color.desk
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  box(ctx, slip, 26, color.paper)
  const head = { x: slip.x, y: slip.y, w: slip.w, h: headHeight }
  box(ctx, head, [26, 26, 0, 0], color.accent)
  waves(ctx, head)

  ctx.textAlign = 'start'
  ctx.fillStyle = 'rgba(255,255,255,.85)'
  ctx.font = font(34, 600)
  ctx.fillText(t.payTo, at(0), slip.y + 78)
  const title = fitLines(ctx, page.name, { width, sizes: [100, 84, 70, 58], maxLines: 2, height: 200 })
  ctx.fillStyle = WHITE
  ctx.font = font(title.size)
  title.lines.forEach((line, i) => ctx.fillText(line, at(0), slip.y + 96 + title.size * (0.9 + i * 1.04)))
  const ask = [request.amount && formatRupiah(request.amount), request.note].filter(Boolean).join(' · ')
  if (ask) write(ask, 0, slip.y + headHeight - 44, { width, sizes: [54, 44, 36], maxLines: 1 }, 700)

  const beside = TILE.w + 28
  const room = width - beside
  /** Numbers and addresses read left to right in every language. */
  const writePlain = (text: string, y: number, sizes: readonly number[], maxLines = 1): void => {
    ctx.save()
    ctx.direction = 'ltr'
    ctx.textAlign = rtl ? 'right' : 'left'
    write(text, beside, y, { width: room, sizes, maxLines })
    ctx.restore()
  }
  let y = slip.y + headHeight
  for (const [index, method] of page.methods.entries()) {
    if (index) {
      ctx.fillStyle = color.rule
      ctx.fillRect(slip.x, y, slip.w, 2)
    }
    await badge(ctx, method, { x: at(0, TILE.w), y: y + 48, ...TILE }, color.rule)
    const code = method.kind === 'account' ? accountProvider(method.provider).code : ''
    ctx.fillStyle = color.soft
    write(methodLabel(method) + (code ? ` · ${fill(t.bankCode, { code })}` : ''), beside, y + 68, { width: room, sizes: [32, 28, 24], maxLines: 1 }, 700)
    ctx.fillStyle = color.text
    switch (method.kind) {
      case 'account':
        writePlain(groupDigits(method.number).join(' '), y + 128, [58, 52, 46, 40])
        write(method.holder, beside, y + 172, { width: room, sizes: [32, 28, 24], maxLines: 1 }, 600)
        break
      case 'link':
        writePlain(method.url.replace('https://', ''), y + 128, [46, 38, 32, 26, 22], 2)
        break
      case 'qris': {
        const qris = parseQris(method.payload)
        write(qris.ok ? qris.value.merchant : '', beside, y + 124, { width: room, sizes: [44, 38, 32, 26], maxLines: 1 })
        const card = { x: 540 - QR_CARD / 2, y: y + 184, w: QR_CARD, h: QR_CARD }
        box(ctx, card, 20, WHITE)
        qr(ctx, method.payload, card.x + 32, card.y + 32, QR_CARD - 64)
      }
    }
    y += rowHeight(method)
  }
  ctx.fillStyle = color.rule
  ctx.fillRect(slip.x, y, slip.w, 2)
  ctx.fillStyle = color.soft
  ctx.textAlign = 'center'
  const foot = fitLines(ctx, t.checkName, { width, sizes: [30, 26, 22], maxLines: 1 })
  ctx.font = font(foot.size, 600)
  ctx.fillText(foot.lines[0] ?? '', 540, y + 66)
  return toPng(ctx)
}
