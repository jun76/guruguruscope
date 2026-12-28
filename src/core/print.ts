import { discArt, discOutline, drumArt, drumCover, svgNamespaces } from '../art/toys'
import { dot, group, line, move, num, repeat, turn } from '../art/shapes'
import { assemblyArt } from '../art/instructions'
import { type Count, type Fit, type Frame, type Mode, latinTitle, mm } from './model'

export const papers = {
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
  B4: [257, 364],
  B3: [364, 515],
  B2: [515, 728],
  B1: [728, 1030],
  B0: [1030, 1456],
} as const
export type Paper = keyof typeof papers | 'custom'
export type PrintKind = Mode | 'base' | 'cover'
export type Sheet = {
  paper: Paper
  width: number
  height: number
  enlarge: boolean
  mirror: boolean
}
export const defaultSheet: Sheet = { paper: 'A4', width: 210, height: 297, enlarge: false, mirror: true }
export type PrintText = {
  disc: string
  drum: string
  base: string
  ruler: string
  tab: string
  cut: string
  cutBase: string
  center: string
  mirrorText: string
  strip: string
  baseText: string
  scaleText: string
  frameLabel: string
  cutParts: string
  attach: string
  mirrorView: string
  glue: string
  slotView: string
  caution: string
  cover: string
  coverText: string
}
export type PrintJob = {
  kind: PrintKind
  count: Count
  frames: Frame[]
  fit: Fit
  sheet: Sheet
  t: PrintText
}

export function layout(kind: PrintKind, count: Count, sheet: Sheet) {
  const pair = sheet.paper === 'custom' ? [sheet.width, sheet.height] : papers[sheet.paper]
  const short = Math.min(...pair),
    long = Math.max(...pair)
  if (!Number.isFinite(long) || !(short >= 210 && long >= 297)) return null
  // Keep a fixed physical diameter unless 'enlarge' was explicitly selected.
  const factor = sheet.enlarge ? Math.min(short / 210, long / 297) : 1
  const landscape = kind === 'drum' || kind === 'cover'
  const width = landscape ? long : short,
    height = landscape ? short : long
  return {
    width,
    height,
    factor,
    diameter: num(mm.diameter[count] * factor),
    bandWidth: num(((mm.diameter[count] * Math.PI) / 2 + mm.drumTab) * factor),
    bandHeight: num(mm.drumWall * factor),
  }
}

function xml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}
const ink = '#182f3c',
  red = '#be3024'
function label(
  x: number,
  y: number,
  str: string,
  size = 3.6,
  anchor = 'middle',
  color = ink,
  bold = false,
) {
  return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" fill="${color}" font-weight="${bold ? 'bold' : 'normal'}">${xml(str)}</text>`
}
function cross(x: number, y: number, fill = ink) {
  return move(
    x,
    y,
    dot(0, 0, 2.4, 'white') + line('M-1.9 0H1.9M0-1.9V1.9', fill, 0.26) + dot(0, 0, 0.42, fill),
  )
}
function printDisk(job: PrintJob) {
  const { sheet, count, frames, fit } = job
  const diameter = mm.diameter[count]
  const outline = discOutline(count)
  return (
    `<defs><clipPath id="rim"><path d="${outline}"/></clipPath></defs>
    <g id="disc" transform="translate(${-diameter / 2} ${-diameter / 2}) scale(${diameter / 1000})">
      <g clip-path="url(#rim)">${discArt(count, frames, fit, sheet.mirror)}</g>
      <path id="cut-rim" d="${outline}" stroke="#151c24" stroke-width="${(0.28 * 1000) / diameter}" fill="none" stroke-linejoin="round"/>
    </g>` + cross(0, 0)
  )
}
function printBase(count: Count) {
  const r = mm.diameter[count] / 2
  return `<g id="base">
  <circle r="${r}" fill="#fff7e6" stroke="${ink}" stroke-width=".28"/>
  <circle r="${r - 7}" fill="none" stroke="#be9854" stroke-dasharray="1 2" stroke-width=".3"/>
  ${repeat(count, i => turn((i * 360) / count, 0, 0, line(`M0 ${3 - r}v3`, ink, 0.34)))}
  ${cross(0, 0)}</g>`
}
function printStrip(job: PrintJob, row: number) {
  const { t, count, frames, fit } = job
  const pitch = (Math.PI * mm.diameter[count]) / count,
    n = count / 2
  const len = pitch * n,
    h = mm.drumWall,
    tab = mm.drumTab
  const slots = repeat(
    n,
    i =>
      `<rect class="slit" x="${num((i + 0.5) * pitch - mm.drumSlitWidth / 2)}" y="${mm.drumSlitTop}" width="${mm.drumSlitWidth}" height="${mm.drumSlitBottom - mm.drumSlitTop}" fill="white" stroke="#000" stroke-width=".22"/>`,
  )
  // For a back-to-back wrap the tab goes on the left of the front-facing artwork.
  const cover = job.kind === 'cover'
  const tabX = cover ? -tab : len
  return `<g id="strip-${row + 1}" transform="translate(${-(len + tab) / 2 + (cover ? tab : 0)} ${row ? 6 : -h - 6})">
    ${label(0, -2.5, `${row + 1}    /    2`, 3.5, 'start', ink, true)}
    ${cover ? drumCover(count, n) : drumArt(count, frames, fit, n * row, n)}
    ${slots}
    <rect x="${tabX}" width="${tab}" height="${h}" fill="#f4d9a5"/>
    <g transform="translate(${tabX + tab / 2 - 1} ${h / 2}) rotate(-90)">${label(0, 2, t.tab, 3.2, 'middle', ink, true)}</g>
    <path d="M${cover ? 0 : len} 0V${h}" fill="none" stroke="${red}" stroke-dasharray="1 1" stroke-width=".26"/>
    <rect class="cut-strip" width="${len + tab}" height="${h}" x="${cover ? -tab : 0}" fill="none" stroke="${ink}" stroke-width=".28"/>
  </g>`
}

function steps(kind: 'disc' | 'base', t: PrintText) {
  const parts = kind === 'disc' ? assemblyArt.disc : assemblyArt.drum
  const labels =
    kind === 'disc' ? [t.cutParts, t.attach, t.mirrorView] : [t.cutParts, t.glue, t.slotView]
  return (
    label(0, -115, t.caution, 3.6, 'middle', red, true) +
    repeat(3, i =>
      move(
        (i - 1) * 61,
        91,
        group('translate(-20.7 0) scale(.23)', parts[i]) +
          label(0, 29, `${i + 1}. ${labels[i]}`, 3.35, 'middle', ink, true),
      ),
    )
  )
}

export function printSvg(job: PrintJob) {
  const { kind, count, sheet, t } = job
  const size = layout(kind, count, sheet)
  if (!size || (kind !== 'base' && job.frames.length !== count)) throw new Error('sheet')
  const { width, height, factor, diameter } = size
  const strip = kind === 'drum' || kind === 'cover'
  const halfW = strip ? 137 : 93
  const halfH = strip ? 94 : 132
  const title = t[kind]
  const caption =
    kind === 'drum'
      ? t.strip
      : kind === 'cover'
        ? t.coverText
        : kind === 'base'
          ? t.baseText
          : sheet.mirror
            ? t.mirrorText
            : t.center
  const obj = strip
    ? printStrip(job, 0) + printStrip(job, 1)
    : kind === 'base'
      ? printBase(count)
      : printDisk(job)
  const desc = `${title} · ${diameter} mm · ${count} ${t.frameLabel}`
  const subtitle = kind === 'base' ? `Ø ${diameter} mm` : `${count} ${t.frameLabel}    Ø ${diameter} mm`
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg ${svgNamespaces} width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" role="img" font-family="sans-serif">
  <title>${latinTitle} | ${xml(desc)}</title><desc>${xml(caption + ' ' + t.scaleText)}</desc>
  <rect width="100%" height="100%" fill="white"/>
  <g transform="translate(${width / 2} ${height / 2}) scale(${factor})">
    ${label(-halfW, -halfH + 4, latinTitle, 5.4, 'start', red, true)}
    ${label(0, -halfH + 4, title, 4.5, 'middle', ink, true)}
    ${label(halfW, -halfH + 4, subtitle, 3.8, 'end', ink, true)}
    ${line(`M${-halfW} ${7 - halfH}H${halfW}`, ink, 0.25)}
    ${obj}
    ${strip ? '' : steps(kind, t)}
    ${label(0, strip ? halfH - 13 : -104, caption, 4, 'middle', ink, true)}
    ${label(-halfW, halfH - 5, kind === 'base' ? t.cutBase : t.cut, 3.3, 'start')}
    ${label(-halfW, halfH, t.scaleText, 3.3, 'start', red, true)}
    <g id="reference-50mm" transform="translate(${halfW} ${halfH - 0.75})">
      ${label(-25 / factor, -3, t.ruler, 3.15 * Math.min(1, 3 / factor), 'middle')}
      <g transform="scale(${1 / factor})">${line('M-50-2V0H0V-2', ink, 0.28)}</g>
    </g>
  </g>
</svg>`
}
