import { escapeXml } from '../shared/share.ts'

// Text is measured roughly, then textLength makes every renderer fit the same box.
const textWidth = (text: string): number =>
  Math.min(300, Math.round([...text].reduce((sum, char) => sum + (/[\u2e80-\uffdc]/.test(char) ? 13 : 7.2), 0)))

export function badgeSvg(label: string): string {
  const text = textWidth(label)
  const width = text + 42
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="28" viewBox="0 0 ${width} 28" role="img" aria-label="${escapeXml(label)}"><rect width="${width}" height="28" rx="5" fill="#2536d9"/><path fill="#fff" d="M10 6h13v17l-2.2-1.7-2.1 1.7-2.2-1.7-2.2 1.7-2.1-1.7L10 23z"/><path stroke="#2536d9" stroke-width="1.8" stroke-linecap="round" d="M13 11h7M13 15h4"/><text x="${32 + text / 2}" y="18.5" fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="12" font-weight="700" text-anchor="middle" textLength="${text}" lengthAdjust="spacingAndGlyphs">${escapeXml(label)}</text></svg>`
}
