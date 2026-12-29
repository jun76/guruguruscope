import { sheetSize, type Sheet } from './sheet'
import { displayNumber } from './display'
import type { PrintText } from './printStrings'
import { ink, printLabels, xml, type Label } from './printLabels'
import {
  discArt,
  discBackArt,
  discOutline,
  drumArt,
  drumCover,
  drumPictures,
  svgNamespaces,
} from '../art/toys'
import { dot, group, line, move, num, repeat, star, turn } from '../art/shapes'
import { assemblyArt } from '../art/instructions'
import { type Count, type Fit, type Frame, type Mode, latinTitle, mm } from './model'
import { armAngles, bandPattern, bandPiece, baseOutline, insertHeight } from './drumPattern'

export { papers, defaultSheet, type Sheet, type Paper } from './sheet'
export { bandPattern }
export type PrintKind = Mode | 'back' | 'base' | 'cover' | 'insert'
export type { PrintText } from './printStrings'
export type PrintJob = {
  kind: PrintKind
  count: Count
  frames: Frame[]
  fit: Fit
  sheet: Sheet
  t: PrintText
  tile?: number
}

// A narrower seam keeps a doubled 16-frame strip inside 10 mm print margins.
const giantTab = 4.5
const overlap = 6 // actual millimetres, including on larger paper
const joinBlue = '#006d96'

export function layout(kind: PrintKind, count: Count, sheet: Sheet) {
  const size = sheetSize(count, sheet)
  if (!size) return null
  const { short, long, factor, partScale, partDiameter, diameter } = size
  const landscape = kind === 'drum' || kind === 'cover' || kind === 'insert'
  const longestStrip = sheet.giant ? Math.ceil(count / 4) : count / 2
  const tab = kind === 'insert' ? 0 : sheet.giant ? giantTab : mm.drumTab
  const h = kind === 'insert' ? insertHeight : mm.drumWall + mm.drumFoot
  const width = landscape ? long : short,
    height = landscape ? short : long
  return {
    width,
    height,
    factor,
    partDiameter,
    diameter,
    bandWidth: num((bandPattern(count).pitch * longestStrip + tab) * partScale * factor),
    bandHeight: num(h * partScale * factor),
  }
}

const red = '#be3024',
  honey = '#ffe09a'
function cross(x: number, y: number, fill = ink) {
  return move(
    x,
    y,
    dot(0, 0, 2.4, 'white') + line('M-1.9 0H1.9M0-1.9V1.9', fill, 0.26) + dot(0, 0, 0.42, fill),
  )
}
function printDisk(job: PrintJob, diameter: number, box: ReturnType<typeof quarterBox> | null) {
  const { sheet, count, frames, fit } = job
  const outline = discOutline(count)
  const back = job.kind === 'back'
  // Avoid embedding a complete set of large photos in every quarter.
  const scale = diameter / 500
  const include = box
    ? (x: number, y: number, half: number) =>
        (x + half) * scale >= box.x0 &&
        (x - half) * scale <= box.x1 &&
        (y + half) * scale >= box.y0 &&
        (y - half) * scale <= box.y1
    : undefined
  const artwork = back ? discBackArt(count) : discArt(count, frames, fit, sheet.mirror, include)
  const tip = (diameter / 2) * (1 - mm.discSlitDepth)
  const stops = repeat(count, i =>
    turn(
      ((i + 0.5) * 360) / count,
      0,
      0,
      `<circle class="cut-stop" cy="${num(-tip)}" r=".6" fill="${red}" stroke="white" stroke-width=".12"/>`,
    ),
  )
  return (
    `<defs><clipPath id="rim"><path d="${outline}"/></clipPath></defs>
    <g id="${back ? 'disc-back' : 'disc'}" transform="translate(${-diameter / 2} ${-diameter / 2}) scale(${diameter / 1000})">
      <g clip-path="url(#rim)">${artwork}</g>
      <path id="cut-rim" d="${outline}" stroke="#151c24" stroke-width="${(0.28 * 1000) / diameter}" fill="none" stroke-linejoin="round"/>
    </g>` +
    stops +
    cross(0, 0)
  )
}
function printBase(count: Count, t: PrintText, label: Label) {
  const { radius: r, foot, tabWidth, tipWidth, holeRadius } = bandPattern(count)
  const outer = r - 0.7,
    inner = r - foot + 0.5
  function point(radius: number, halfWidth: number) {
    const angle = halfWidth / radius
    return [num(radius * Math.sin(angle)), num(-radius * Math.cos(angle))]
  }
  const [x, y] = point(outer, tabWidth / 2)
  const [a, b] = point(inner, tipWidth / 2)
  const target = `M${-x} ${y}A${outer} ${outer} 0 0 1 ${x} ${y}L${a} ${b}A${inner} ${inner} 0 0 0 ${-a} ${b}Z`
  // A small rotation keeps the three string marks off the joins in giant mode.
  // Only the blue marks are pierced for suspension. The centre is for a pin.
  const arm = `<path class="glue-target" d="${target}" fill="${honey}"/>
    ${label(0, -r + foot / 2 + 1, t.tab, 2.85, 'middle', ink, tipWidth - 1)}
    <g class="string-hole" transform="translate(0 ${-holeRadius})">
      ${dot(0, 0, 3.3, joinBlue) + dot(0, 0, 1.85, 'white') + dot(0, 0, 0.6, joinBlue)}
    </g>`
  return `<g id="base" transform="rotate(15)">
    <path id="cut-base" d="${baseOutline(count)}" fill="#fff7e6" stroke="${ink}" stroke-width=".32" stroke-linejoin="round"/>
    ${armAngles.map(angle => turn(angle, 0, 0, arm)).join('')}
    ${dot(0, 0, 10, '#147777') + dot(0, 0, 9, honey) + star(0, 0, 8.8, red, 8)}
    ${turn(-15, 0, 0, cross(0, 0))}
  </g>`
}

function printInsert(job: PrintJob, row: number, label: Label) {
  const {
    count,
    frames,
    fit,
    sheet: { giant },
  } = job
  const { sections, start, n, len } = bandPiece(count, row, giant)
  // Straight, butt-joined pieces. Leave the final seam free to slide a
  // little to accommodate the thickness of the existing drum and liner.
  const y = giant ? -34 : row ? -26 : -71
  return `<g id="insert-${row + 1}" transform="translate(${-len / 2} ${y})">
    ${label(0, -2, `${row + 1}    /    ${sections}`, giant ? 2.6 : 3.6, 'start', joinBlue)}
    ${drumPictures(count, frames, fit, start, n, true)}
    <rect class="cut-insert" width="${len}" height="${insertHeight}" fill="none" stroke="${ink}" stroke-width=".28"/>
  </g>`
}

function insertGuide(t: PrintText, label: Label) {
  const names = [t.tapeBack, t.tuckInside, t.matchTips]
  return repeat(3, i =>
    move(
      (i - 1) * 87,
      19,
      group('translate(-30.6 0) scale(.34)', assemblyArt.insert[i]) +
        label(0, 43, `${i + 1}. ${names[i]}`, 4, 'middle', ink, 84),
    ),
  )
}

function printStrip(job: PrintJob, row: number, label: Label) {
  const { t, count, frames, fit } = job
  const { pitch, foot, tabWidth, tipWidth } = bandPattern(count)
  const giant = job.sheet.giant
  const cover = job.kind === 'cover'
  const { sections, start, n, len, tabs } = bandPiece(count, row, giant, cover)
  const h = mm.drumWall,
    tab = giant ? giantTab : mm.drumTab
  // For a back-to-back wrap the tab goes on the left of the front-facing artwork.
  const tabX = cover ? -tab : len
  const left = cover ? -tab : 0,
    right = cover ? len : len + tab
  // Glue goes on the yellow picture-side tab. Its reverse stays visible
  // outside the ring, so continue the pattern across the overlap.
  const seam = `<rect class="join-tab" x="${tabX}" width="${tab}" height="${h}" fill="${honey}"/>`
  const join = cover
    ? `<defs><clipPath id="join-${row}">${seam}</clipPath></defs>
       <g clip-path="url(#join-${row})">${move(-pitch, 0, drumCover(count, 1))}</g>`
    : seam +
      `<g transform="translate(${tabX + tab / 2} ${h / 2}) rotate(-90)">${label(0, giant ? 0.83 : 1.1, giant ? `${row + 1} → ${((row + 1) % sections) + 1}   ${t.tab}` : t.tab, giant ? 2.4 : 3.2)}</g>`
  // Walk the perimeter clockwise. Each opening is part of that one cut,
  // with no stroke across its mouth and no solid line along a fold.
  let outline = `M${left} 0`
  const slots = repeat(n, i => {
    const x = (i + 0.5) * pitch
    const start = num(x - mm.drumSlitWidth / 2)
    const v = `L${num(x)} ${mm.drumSlitBottom}L${num(x + mm.drumSlitWidth / 2)} 0`
    outline += `H${start}${v}`
    return `<path class="slit" d="M${start} 0${v}" fill="white" stroke="white" stroke-width=".65" stroke-linejoin="round"/>`
  })
  outline += `H${num(right)}V${h}`
  const feet = tabs
    .map(x => {
      const from = num(x + tabWidth / 2),
        to = num(x - tabWidth / 2)
      const edge = `L${num(x + tipWidth / 2)} ${h + foot}H${num(x - tipWidth / 2)}L${to} ${h}`
      outline += `H${from}${edge}`
      return (
        `<path class="base-tab" d="M${from} ${h}${edge}Z" fill="${honey}"/>
       <path class="fold-tabs" d="M${to} ${h}H${from}" fill="none" stroke="${red}" stroke-dasharray="2 1" stroke-width=".45"/>` +
        label(num(x), h + foot / 2 + 1.1, cover ? t.tab : t.foldIn, 2.8, 'middle', ink, tipWidth - 1)
      )
    })
    .join('')
  outline += `H${left}Z`
  const y = giant ? -(h + foot) / 2 : row ? 2 : -h - foot - 5
  return `<g id="strip-${row + 1}" transform="translate(${-(len + tab) / 2 + (cover ? tab : 0)} ${y})">
    ${label(left, -2, `${row + 1}    /    ${sections}`, giant ? 2.45 : 3.2, 'start', giant ? joinBlue : ink)}
    ${cover ? drumCover(count, n) : drumArt(count, frames, fit, start, n)}
    ${slots}
    ${join}
    ${feet}
    <path class="cut-strip" d="${outline}" fill="none" stroke="#101c26" stroke-width=".28" stroke-linejoin="round"/>
  </g>`
}

function steps(kind: 'disc' | 'base', t: PrintText, label: Label) {
  const parts = kind === 'disc' ? assemblyArt.disc : assemblyArt.drum
  const labels =
    kind === 'disc' ? [t.cutParts, t.attach, t.mirrorView] : [t.cutParts, t.joinRing, t.glue, t.slotView]
  const space = 184 / labels.length
  return (
    label(0, -115, t.caution, 3.6, 'middle', red, 185) +
    repeat(labels.length, i =>
      move(
        (i - (labels.length - 1) / 2) * space,
        91,
        group('translate(-20.7 0) scale(.23)', parts[i]) +
          label(0, 29, `${i + 1}. ${labels[i]}`, 3.15, 'middle', ink, space - 2),
      ),
    )
  )
}

// Coordinates are in the assembled circle, with the axle at (0, 0). The
// left and top sheets reprint 6 mm of the image underneath their neighbours.
// Keep the registration marks just outside the rim, on the part to discard.
function quarterBox(radius: number, tile: number, factor: number) {
  const right = tile % 2 !== 0
  const lower = tile >= 2
  const extent = radius + 4
  const x0 = right ? 0 : -extent,
    x1 = right ? extent : overlap / factor
  const y0 = lower ? 0 : -extent,
    y1 = lower ? extent : overlap / factor
  return { x0, x1, y0, y1, right, lower, radius }
}

function quarter(art: string, box: ReturnType<typeof quarterBox>) {
  const { x0, x1, y0, y1, right, lower, radius } = box
  const bounds = `x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}"`
  const mark = `<path d="M0 -1.65L1.65 0L0 1.65L-1.65 0Z" fill="${joinBlue}"/>`
  const marks =
    move(0, (lower ? 1 : -1) * (radius + 2), mark) + move((right ? 1 : -1) * (radius + 2), 0, mark)
  return group(
    `translate(${-(x0 + x1) / 2} ${-(y0 + y1) / 2})`,
    `<defs><clipPath id="quarter"><rect ${bounds}/></clipPath></defs>
    <g clip-path="url(#quarter)"><g transform="scale(2)">${art}</g>${marks}</g>
    <rect class="trim" ${bounds} fill="none" stroke="${joinBlue}" stroke-width=".24" stroke-dasharray="2 1"/>`,
  )
}

function joinGuide(tile: number, t: PrintText, label: Label) {
  const map = repeat(4, i => {
    const active = i === tile
    const fill = active ? joinBlue : '#e5f4f5'
    return move(
      -92 + (i % 2) * 10.5,
      -121 + Math.floor(i / 2) * 10.5,
      `<rect width="9.6" height="9.6" fill="${fill}" stroke="${joinBlue}" stroke-width=".25"/>` +
        label(4.8, 6.6, String(i + 1), 4.8, 'middle', active ? 'white' : joinBlue),
    )
  })
  return (
    map +
    label(-67, -114, t.tileCut, 4, 'start', joinBlue, 159) +
    label(-67, -105.5, t.tileGlue, 3.8, 'start', ink, 159)
  )
}

export function printSvg(job: PrintJob) {
  const { kind, count, sheet, t, tile = 0 } = job
  const { giant } = sheet
  const size = layout(kind, count, sheet)
  if (
    !size ||
    ((kind === 'disc' || kind === 'drum' || kind === 'insert') && job.frames.length !== count) ||
    !Number.isInteger(tile) ||
    tile < 0 ||
    tile >= (giant ? 4 : 1)
  )
    throw new Error('sheet')
  const { label, defs } = printLabels()
  const { width, height, factor } = size
  const diameter = displayNumber(size.diameter)
  const strip = kind === 'drum' || kind === 'cover' || kind === 'insert'
  const halfW = strip ? 137 : 93
  const halfH = strip ? 94 : 132
  const title =
    kind === 'disc' || kind === 'back' ? `${t.disc} · ${kind === 'disc' ? t.front : t.back}` : t[kind]
  const caption = {
    disc: sheet.mirror ? t.mirrorText : t.center,
    back: t.backText,
    drum: t.strip,
    cover: t.coverText,
    base: t.baseText,
    insert: t.insertHint,
  }[kind]
  let body: string
  if (kind === 'insert') {
    body =
      (giant
        ? group('scale(2)', printInsert(job, tile, label))
        : printInsert(job, 0, label) + printInsert(job, 1, label)) +
      insertGuide(t, label) +
      label(0, 70, t.insertJoin, 3.7, 'middle', ink, halfW * 2)
  } else if (strip) {
    body = giant
      ? group('scale(2)', printStrip(job, tile, label)) +
        label(0, -80.5, kind === 'drum' ? t.giantRing : t.giantWrap, 4, 'middle', joinBlue, 212)
      : printStrip(job, 0, label) + printStrip(job, 1, label)
  } else {
    const box = giant ? quarterBox(size.partDiameter, tile, factor) : null
    const art = kind === 'base' ? printBase(count, t, label) : printDisk(job, size.partDiameter, box)
    body = box
      ? joinGuide(tile, t, label) + quarter(art, box) + label(0, 115, t.caution, 3.6, 'middle', red, 186)
      : art + steps(kind === 'base' ? 'base' : 'disc', t, label)
    if (kind === 'base') body += label(0, giant ? 96 : -94, t.hang, 3.8, 'middle', joinBlue, 186)
  }
  const cutHint =
    kind === 'base' ? t.cutBase : kind === 'insert' ? t.insertFit : strip ? t.foldLine : t.cut
  const desc = `${title} · ${diameter} mm · ${count} ${t.frameLabel}${giant ? ` · ${tile + 1}/4` : ''}`
  const subtitle = kind === 'base' ? `Ø ${diameter} mm` : `${count} ${t.frameLabel}    Ø ${diameter} mm`
  const rulerSize = Math.min(3.15, 9.45 / factor)
  const content = `<g transform="translate(${width / 2} ${height / 2}) scale(${factor})">
    ${label(-halfW, -halfH + 4, latinTitle, 5.4, 'start', red, 44)}
    ${label(0, -halfH + 4, title, 4.5, 'middle', ink, 86)}
    ${label(halfW, -halfH + 4, subtitle, 3.8, 'end', ink, 47)}
    ${line(`M${-halfW} ${7 - halfH}H${halfW}`, ink, 0.25)}
    ${body}
    ${label(0, kind === 'insert' ? 77 : strip ? halfH - 10.5 : giant ? 105 : -104, caption, strip ? 3.7 : 4, 'middle', ink, halfW * 2)}
    ${label(-halfW, halfH - 5, cutHint, 3.3, 'start', ink, halfW * 2 - 54 / factor)}
    ${label(-halfW, halfH, t.scaleText, 3.3, 'start', red, halfW * 2 - 54 / factor)}
    <g id="reference-50mm" transform="translate(${halfW} ${halfH - 0.75})">
      ${label(-25 / factor, -3, t.ruler, rulerSize, 'middle', ink, 50 / factor)}
      <g transform="scale(${1 / factor})">${line('M-50-2V0H0V-2', ink, 0.28)}</g>
    </g>
  </g>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg ${svgNamespaces} width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}" role="img">
  <title>${latinTitle} | ${xml(desc)}</title><desc>${xml(caption + ' ' + t.scaleText)}</desc>
  ${defs()}
  <rect width="${width}" height="${height}" fill="white"/>
  ${content}
</svg>`
}
