import {
  Duplex,
  LineCapStyle,
  LineJoinStyle,
  PDFDocument,
  PDFName,
  PDFNumber,
  PrintScaling,
  type PDFImage,
  type PDFOperator,
  type PDFPage,
  appendBezierCurve,
  clip,
  closePath,
  concatTransformationMatrix,
  drawEllipsePath,
  endPath,
  fill,
  fillAndStroke,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rectangle,
  setDashPattern,
  setFillingRgbColor,
  setLineCap,
  setLineJoin,
  setLineWidth,
  setStrokingRgbColor,
  stroke,
  translate,
} from 'pdf-lib'
import svgpath from 'svgpath'
import { kitPages, type KitJob } from './kit'
import { layout, printSvg } from './print'
import { type Frame, latinTitle } from './model'

// Only the shapes emitted by printSvg are interpreted. The media importer
// has already reduced any user artwork to embedded PNG or JPEG frames.
const attrNumber = (el: Element, name: string) => Number(el.getAttribute(name))
const link = (el: Element) => el.getAttribute('xlink:href') ?? el.getAttribute('href') ?? ''

function color(value: string): [number, number, number] {
  if (value === 'white') return [1, 1, 1]
  const rgb = Number.parseInt(value.slice(1), 16)
  return [(rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255]
}

function path(data: string) {
  const ops: PDFOperator[] = []
  const curve = svgpath(data).abs().unshort().unarc()
  if (curve.err) throw new Error(curve.err)
  curve.iterate((s, _, x, y) => {
    switch (s[0]) {
      case 'M':
        ops.push(moveTo(s[1], s[2]))
        break
      case 'L':
        ops.push(lineTo(s[1], s[2]))
        break
      case 'H':
        ops.push(lineTo(s[1], y))
        break
      case 'V':
        ops.push(lineTo(x, s[1]))
        break
      case 'C':
        ops.push(appendBezierCurve(s[1], s[2], s[3], s[4], s[5], s[6]))
        break
      case 'Q':
        // Elevate a quadratic to a cubic without changing its outline.
        ops.push(
          appendBezierCurve(
            (x + 2 * s[1]) / 3,
            (y + 2 * s[2]) / 3,
            (s[3] + 2 * s[1]) / 3,
            (s[4] + 2 * s[2]) / 3,
            s[3],
            s[4],
          ),
        )
        break
      case 'Z':
        ops.push(closePath())
        break
      default:
        throw new Error('Unsupported path command')
    }
  })
  return ops
}

function geometry(el: Element) {
  switch (el.localName) {
    case 'path':
      return path(el.getAttribute('d')!)
    case 'image':
    case 'svg':
    case 'rect':
      return [
        rectangle(
          attrNumber(el, 'x'),
          attrNumber(el, 'y'),
          attrNumber(el, 'width'),
          attrNumber(el, 'height'),
        ),
      ]
    case 'circle':
    case 'ellipse':
      return drawEllipsePath({
        x: attrNumber(el, 'cx'),
        y: attrNumber(el, 'cy'),
        xScale: attrNumber(el, 'r') || attrNumber(el, 'rx'),
        yScale: attrNumber(el, 'r') || attrNumber(el, 'ry'),
      })
    default:
      throw new Error('Unsupported print shape: ' + el.localName)
  }
}

type Artwork = { source: Frame[]; embedded: Map<string, PDFImage> }

async function picture(page: PDFPage, el: Element, art: Artwork) {
  const uri = art.source[Number(link(el).slice(1))].uri
  let image = art.embedded.get(uri)
  if (!image) {
    if (uri.startsWith('data:image/png;base64,')) image = await page.doc.embedPng(uri)
    else if (uri.startsWith('data:image/jpeg;base64,')) image = await page.doc.embedJpg(uri)
    else throw new Error('Unsupported image')
    // Compress each image right away so large sets of transparent frames
    // don't have to stay decoded in memory until the last page is ready.
    await image.embed()
    art.embedded.set(uri, image)
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  const w = attrNumber(el, 'width'),
    h = attrNumber(el, 'height')
  const fit = el.getAttribute('preserveAspectRatio')?.includes('slice') ? Math.max : Math.min
  const { width, height } = image.scale(fit(w / image.width, h / image.height))
  page.pushOperators(...geometry(el), clip(), endPath())
  // The paper's y axis points down. Flip the bitmap back upright.
  page.drawImage(image, {
    x: attrNumber(el, 'x') + (w - width) / 2,
    y: attrNumber(el, 'y') + (h + height) / 2,
    width,
    height: -height,
  })
}

async function paint(page: PDFPage, svg: Document, art: Artwork) {
  const glyphs = new Map<string, PDFOperator[]>()
  async function children(group: Element) {
    for (const el of group.children) {
      if (['title', 'desc', 'defs'].includes(el.localName)) continue
      page.pushOperators(pushGraphicsState())
      if (el.getAttribute('transform')) {
        const { a, b, c, d, e, f } = (el as SVGGraphicsElement).transform.baseVal.consolidate()!.matrix
        page.pushOperators(concatTransformationMatrix(a, b, c, d, e, f))
      }
      const mask = el.getAttribute('clip-path')
      if (mask) {
        const clipShape = svg.getElementById(mask.slice(5, -1))!.firstElementChild!
        page.pushOperators(...geometry(clipShape), clip(), endPath())
      }
      const interior = el.getAttribute('fill')
      if (interior && interior !== 'none') page.pushOperators(setFillingRgbColor(...color(interior)))
      if (el.localName === 'g' || el.localName === 'svg') {
        // The rabbit disappears into its hat through a clipped viewport.
        if (el.localName === 'svg') page.pushOperators(...geometry(el), clip(), endPath())
        await children(el)
      } else if (el.localName === 'use') {
        const id = link(el).slice(1)
        if (!glyphs.has(id)) glyphs.set(id, geometry(svg.getElementById(id)!))
        page.pushOperators(
          translate(attrNumber(el, 'x'), attrNumber(el, 'y')),
          ...glyphs.get(id)!,
          fill(),
        )
      } else if (el.localName === 'image') {
        await picture(page, el, art)
      } else {
        const edge = el.getAttribute('stroke')
        if (edge) {
          page.pushOperators(
            setStrokingRgbColor(...color(edge)),
            setLineWidth(attrNumber(el, 'stroke-width') || 1),
          )
          if (el.getAttribute('stroke-linecap') === 'round')
            page.pushOperators(setLineCap(LineCapStyle.Round))
          if (el.getAttribute('stroke-linejoin') === 'round')
            page.pushOperators(setLineJoin(LineJoinStyle.Round))
          const dash = el.getAttribute('stroke-dasharray')
          if (dash) page.pushOperators(setDashPattern(dash.split(/[ ,]+/).map(Number), 0))
        }
        const action = edge ? (interior === 'none' ? stroke() : fillAndStroke()) : fill()
        page.pushOperators(...geometry(el), action)
      }
      page.pushOperators(popGraphicsState())
    }
  }
  await children(svg.documentElement)
}

export async function printPdf(job: KitJob): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  doc.setCreator(latinTitle)
  doc.setTitle(latinTitle + ' · ' + job.t[job.kind])
  const prefs = doc.catalog.getOrCreateViewerPreferences()
  prefs.setPrintScaling(PrintScaling.None)
  prefs.setDuplex(Duplex.Simplex)
  const parser = new DOMParser()
  // Pass short references through XML. One frame can span several sheets.
  const art: Artwork = { source: job.frames, embedded: new Map() }
  const frames = job.frames.map((frame, i) => ({ ...frame, uri: '#' + i }))
  for (const part of kitPages({ ...job, frames })) {
    const size = layout(part.kind, part.count, part.sheet)
    if (!size) throw new Error('sheet')
    // At the default scale, PDF's 14,400-unit page limit is 5,080 mm.
    const unit = Math.ceil(Math.max(size.width, size.height) / 5080)
    const mm = 72 / 25.4 / unit
    const page = doc.addPage([size.width * mm, size.height * mm])
    if (unit > 1) page.node.set(PDFName.of('UserUnit'), PDFNumber.of(unit))
    page.pushOperators(concatTransformationMatrix(mm, 0, 0, -mm, 0, page.getHeight()))
    const svg = parser.parseFromString(printSvg(part), 'image/svg+xml')
    if (svg.documentElement.localName !== 'svg') throw new Error('Invalid template')
    await paint(page, svg, art)
  }
  return doc.save()
}
