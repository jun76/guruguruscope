import { describe, expect, it } from 'vitest'
import { strFromU8, unzipSync } from 'fflate'
import sharp from 'sharp'
import { counts, example, mm, type Count } from '../src/core/model'
import { bandPattern, bandPiece, baseOutline, insertHeight, insertTop } from '../src/core/drumPattern'
import { defaultSheet, layout, papers, printSvg, type PrintJob, type PrintKind } from '../src/core/print'
import { kitPages, printKit, printName, type KitJob } from '../src/core/kit'
import { localeKeys, translations } from '../src/i18n'

const giant = { ...defaultSheet, giant: true }
const sample = (count: Count) => ({
  count,
  fit: 'contain' as const,
  frames: example('seal', count),
  sheet: giant,
  t: translations.ja,
})
const parts: PrintKind[] = ['disc', 'back', 'drum', 'base', 'cover', 'insert']
function trim(svg: string) {
  const rect = svg.match(/class="trim" x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/)!
  const [x, y, w, h] = rect.slice(1).map(Number)
  return { x, y, w, h }
}

describe('portable print templates', () => {
  it.each(localeKeys)('outlines every glyph in %s, including mixed numbers and punctuation', lang => {
    const t = translations[lang]
    for (const kind of parts) {
      for (const sheet of [defaultSheet, giant]) {
        const svg = printSvg({ ...sample(12), t, sheet, kind })
        expect(svg).toContain(`aria-label="${t.scaleText}"`)
        expect(svg).not.toMatch(/<text\b|font-family|NaN|undefined/)
        const paths = new Set([...svg.matchAll(/<path id="(letter-\w+)" d="M/g)].map(m => m[1]))
        const uses = [...svg.matchAll(/<use [^>]+xlink:href="#([^"]+)"/g)]
        expect(uses.length).toBeGreaterThan(70)
        expect(uses.every(m => paths.has(m[1]))).toBe(true)
        if (lang === 'ja' && kind === 'disc') {
          for (const c of '100%V、。')
            expect(paths.has('letter-' + c.codePointAt(0)!.toString(16))).toBe(true)
          expect(svg).not.toMatch(/\p{Script=Han}/u)
        }
      }
    }
  })

  it.each(['disc', 'drum', 'insert'] as const)(
    'numbers the %s bundle by part and includes the preview exactly',
    kind => {
      const job: KitJob = { ...sample(10), kind }
      const files = unzipSync(printKit(job))
      const pages = [...kitPages(job)]
      expect(pages.length).toBe({ disc: 8, drum: 12, insert: 4 }[kind])
      expect(Object.keys(files)).toEqual(pages.map(p => printName(p.kind, p.count, p.sheet, p.tile)))
      for (const [i, page] of pages.entries()) {
        expect(page.tile).toBe(i % 4)
        const filename = printName(page.kind, page.count, page.sheet, page.tile)
        expect(filename).toMatch(/-giant-[1-4]of4\.svg$/)
        expect(strFromU8(files[filename]) === printSvg(page)).toBe(true)
      }
      for (const tile of [-1, 0.5, 4]) expect(() => printSvg({ ...job, tile })).toThrow('sheet')
    },
  )
})

describe('automatic paper scaling', () => {
  it('rounds the printed caption without rounding the actual size', () => {
    const job = { ...sample(10), sheet: defaultSheet }
    for (const kind of parts) {
      const svg = printSvg({ ...job, kind })
      expect(svg).toContain('Ø 106.3 mm')
      expect(svg).not.toContain('Ø 106.25 mm')
      expect(layout(kind, 10, defaultSheet)!.diameter).toBe(106.25)
      if (kind === 'disc' || kind === 'back')
        expect(svg).toContain('translate(-53.125 -53.125) scale(0.10625)')
      if (kind === 'base') expect(svg).toContain('id="cut-base" d="M0 -53.125A53.125 53.125')
    }
  })

  it('uses a constant distance per frame and a maximum diameter of 170 mm on A4', () => {
    for (const kind of parts) {
      const diameters = counts.map(n => layout(kind, n, defaultSheet)!.diameter)
      expect(diameters).toEqual([85, 106.25, 127.5, 170])
    }
    for (const count of counts) {
      expect(mm.diameter[count] / count).toBe(170 / 16)
    }
  })

  it.each(parts)('keeps the %s proportional to frame count on larger and custom paper', kind => {
    for (const count of counts) {
      for (const giant of [false, true]) {
        const sheet = { ...defaultSheet, giant }
        const a4 = layout(kind, count, sheet)!
        const a3 = layout(kind, count, { ...sheet, paper: 'A3' })!
        const a2 = layout(kind, count, { ...sheet, paper: 'A2' })!
        expect(a4.diameter).toBe(count * 10.625 * (giant ? 2 : 1))
        expect(a3.diameter).toBeCloseTo(a4.diameter * (420 / 297), 3)
        expect(a2.diameter).toBe(2 * a4.diameter)
        const custom = { ...sheet, paper: 'custom' as const }
        for (const [width, height] of [
          [420, 594],
          [594, 420],
        ]) {
          expect(layout(kind, count, { ...custom, width, height })).toEqual(a2)
        }
      }
    }
  })
})

describe.each(counts)('reusable drum with %i slots', count => {
  const { radius, pitch, armWidth, tabWidth, holeRadius } = bandPattern(count)
  const frames = Array.from({ length: count }, (_, i) => ({
    name: String(i),
    uri: `data:image/png;base64,TEST${i}`,
  }))

  it.each([false, true])('aligns the two faces, the tabs and all three arms (giant %s)', giant => {
    const centers = []
    for (let row = 0; row < (giant ? 4 : 2); row++) {
      const { start, len, tabs } = bandPiece(count, row, giant)
      const wrap = bandPiece(count, row, giant, true)
      for (const [i, x] of tabs.entries()) {
        expect(Math.min(x, len - x)).toBeGreaterThan(tabWidth / 2 + 1.5)
        expect(wrap.tabs[tabs.length - 1 - i] + x).toBeCloseTo(len, 8)
        centers.push(start * pitch + x)
      }
    }
    expect(centers).toHaveLength(3)
    centers.sort((a, b) => a - b)
    for (let i = 1; i < 3; i++)
      expect((centers[i] - centers[i - 1]) / radius).toBeCloseTo((2 * Math.PI) / 3, 9)
  })

  it('leaves broad bridges under the tabs and open edges for stapling', async () => {
    // Check the actual cut path rather than the dimensions used to compute it.
    const template = `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="1440" viewBox="-90 -90 180 180"><path d="${baseOutline(count)}"/></svg>`
    const mask = await sharp(Buffer.from(template))
      .ensureAlpha()
      .extractChannel('alpha')
      .raw()
      .toBuffer()
    for (const deg of [0, 120, 240]) {
      const a = (deg * Math.PI) / 180
      const inside = (x: number, depth: number) => {
        const u = Math.floor(720 + 8 * (x * Math.cos(a) + depth * Math.sin(a)))
        const v = Math.floor(720 + 8 * (x * Math.sin(a) - depth * Math.cos(a)))
        return mask[v * 1440 + u] > 127
      }
      expect(inside(0, radius - 0.25)).toBe(true)
      for (const side of [-1, 1]) {
        expect(inside((side * tabWidth) / 2, radius - 2)).toBe(true)
        expect(inside(side * 4, holeRadius)).toBe(true)
        for (let y = radius * 0.4; y < radius - 6; y++)
          expect(inside(side * (armWidth / 2 - 0.25), y)).toBe(true)
        expect(inside(side * (armWidth / 2 + 2), radius * 0.72)).toBe(false)
      }
    }
  })

  it.each([false, true])(
    'makes a loose liner with no slots, feet or seam allowances (giant %s)',
    giant => {
      const sheet = { ...defaultSheet, giant }
      const job: KitJob = { ...sample(count), frames, kind: 'insert', sheet }
      const pages = [...kitPages(job)]
      expect(pages).toHaveLength(giant ? 4 : 1)
      const strips = pages.map(printSvg).join('')
      expect(strips).not.toMatch(/class="(slit|fold-tabs|base-tab|join-tab|glue-target|cut-strip)"/)
      expect([...strips.matchAll(/<image [^>]+TEST(\d+)"/g)].map(m => Number(m[1]))).toEqual(
        frames.map((_, i) => i),
      )
      const pieces = [...strips.matchAll(/class="cut-insert" width="([\d.]+)" height="([\d.]+)"/g)]
      expect(pieces).toHaveLength(giant ? 4 : 2)
      const size = layout('insert', count, sheet)!
      expect(size.height).toBeLessThan(size.width)
      expect(size.bandHeight).toBe(insertHeight * (giant ? 2 : 1))
      expect(insertTop).toBeGreaterThan(mm.drumSlitBottom)
      expect(insertTop + insertHeight).toBe(mm.drumWall)
      expect(mm.drumPictureCenter - 15.5).toBeGreaterThan(insertTop)
      for (const [i, [, w, h]] of pieces.entries()) {
        expect(+h).toBe(insertHeight)
        expect(+w).toBeCloseTo(bandPiece(count, i, giant).len, 7)
      }
      const length = pieces.reduce((sum, m) => sum + Number(m[1]), 0)
      expect(length * (giant ? 2 : 1)).toBeCloseTo(Math.PI * size.diameter, 8)
      expect(() => printSvg({ ...job, frames: frames.slice(1) })).toThrow('sheet')
    },
  )
})

describe.each(counts)('giant sheets at %i frames', count => {
  const job = sample(count)
  it('keeps all parts at double scale on portrait and landscape sheets', () => {
    for (const paper of [...(Object.keys(papers) as Array<keyof typeof papers>), 'custom' as const]) {
      const sheet = { ...giant, paper, width: 517.2, height: 235.5 }
      const disc = layout('disc', count, sheet)!
      const drum = layout('drum', count, sheet)!
      const factor = disc.factor
      const diameter = 2 * mm.diameter[count] * factor
      expect(drum.diameter).toBeCloseTo(diameter, 2)
      expect(layout('base', count, sheet)!.diameter).toBe(drum.diameter)
      expect(layout('cover', count, sheet)).toEqual(drum)
      expect(layout('back', count, sheet)).toEqual(disc)
      expect(disc.diameter).toBe(drum.diameter)
      expect(drum.bandWidth).toBeLessThan(drum.width - 20)
      expect(drum.bandHeight).toBeLessThan(drum.height - 20)
      expect(disc.diameter / 2 + 4 * factor + 6).toBeLessThanOrEqual(disc.width - 20)
    }
  })

  it('joins on a 6 mm overlap and registers the front and back on the same cuts', () => {
    for (const paper of ['A4', 'A3', 'B0'] as const) {
      const sheet = { ...giant, paper }
      const { factor } = layout('disc', count, sheet)!
      const boxes = Array.from({ length: 4 }, (_, tile) => {
        const front = printSvg({ ...job, kind: 'disc', sheet, tile })
        const back = printSvg({ ...job, kind: 'back', sheet, tile })
        expect(trim(front)).toEqual(trim(back))
        for (const s of [front, back]) {
          expect(s).toContain(`scale(${1 / factor})`)
          expect(s).toContain('M-50-2V0H0V-2')
        }
        return trim(front)
      })
      const [a, b, c, d] = boxes
      expect((a.x + a.w - b.x) * factor).toBeCloseTo(6, 7)
      expect((a.y + a.h - c.y) * factor).toBeCloseTo(6, 7)
      expect(a.w).toEqual(c.w)
      expect(b.h).toEqual(a.h)
      expect(d.x).toEqual(0)
      expect(d.y).toEqual(0)
      expect(d.w - a.x).toEqual(2 * mm.diameter[count] + 8)
      expect(d.h - a.y).toEqual(2 * mm.diameter[count] + 8)
    }
  })

  it('keeps each frame whole, with three tabs mirrored on the outer wrap', () => {
    const frames = Array.from({ length: count }, (_, i) => ({
      name: String(i),
      uri: `data:image/png;base64,TEST${i}`,
    }))
    const visible = []
    let length = 0,
      feet = 0
    for (let tile = 0; tile < 4; tile++) {
      const strip = printSvg({ ...job, frames, kind: 'drum', tile })
      const cover = printSvg({ ...job, frames, kind: 'cover', tile })
      const images = [...strip.matchAll(/<image [^>]+TEST(\d+)"/g)]
      expect(images.length).toBe(count === 10 ? (tile % 2 === 0 ? 3 : 2) : count / 4)
      visible.push(...images.map(m => Number(m[1])))
      const len = Number(cover.match(/class="cut-strip" d="[^"]*H([\d.]+)V66/)![1])
      length += len * 2
      const folds = (s: string) => [...s.matchAll(/class="fold-tabs" d="M([\d.]+) 66H([\d.]+)"/g)]
      const front = folds(strip),
        back = folds(cover).reverse()
      expect(front).toHaveLength(back.length)
      for (const [i, [, a, b]] of front.entries()) {
        expect(+a + Number(back[i][2])).toBeCloseTo(len, 2)
        expect(+b + Number(back[i][1])).toBeCloseTo(len, 2)
      }
      feet += front.length
      for (const part of [strip, cover]) {
        expect(part.match(/class="slit"/g)).toHaveLength(images.length)
        expect(part.match(/class="base-tab"/g) ?? []).toHaveLength(front.length)
        expect(part.match(/class="join-tab"/g)).toHaveLength(1)
        expect(part).toContain(`id="strip-${tile + 1}"`)
      }
    }
    expect(visible).toEqual(frames.map((_, i) => i))
    expect(feet).toBe(3)
    expect(length).toBeCloseTo(Math.PI * layout('base', count, giant)!.diameter, 2)
  })
})

// Render the four sheets with their physical coordinates. Following the blue
// crop box should reproduce the exact front, including pictures across a join.
it.each(['disc', 'back', 'base'] as const)(
  'reassembles the printed %s without a shift at either seam',
  async kind => {
    const job: PrintJob = { ...sample(10), kind }
    const print = (svg: string, pixels: number) =>
      sharp(
        Buffer.from(
          svg.replace(
            'width="210mm" height="297mm"',
            `width="${210 * pixels}" height="${297 * pixels}"`,
          ),
        ),
      ).removeAlpha()
    const radius = layout(kind, job.count, job.sheet)!.diameter / 2
    // At 8 px/mm, both halves of a 106.25 mm diameter land on whole pixels.
    const px = 8
    const expected = print(printSvg({ ...job, sheet: { ...job.sheet, giant: false } }), 2 * px)
    const r = radius * px
    const reference = await expected
      .extract({ left: 210 * px - r, top: 297 * px - r, width: 2 * r, height: 2 * r })
      .raw()
      .toBuffer()
    for (let tile = 0; tile < 4; tile++) {
      const svg = printSvg({ ...job, tile })
      const { x, y, w, h } = trim(svg)
      const part = await print(svg, px)
        .extract({
          left: ((210 - w) * px) / 2,
          top: ((297 - h) * px) / 2,
          width: px * w,
          height: px * h,
        })
        .raw()
        .toBuffer()
      // Ignore the dashed trim stroke itself but check both layers in the overlap.
      let diff = 0,
        n = 0
      for (let row = 2; row < px * h - 2; row++) {
        const v = row + px * y + r
        if (v < 0 || v >= 2 * r) continue
        for (let col = 2; col < px * w - 2; col++) {
          const u = col + px * x + r
          if (u < 0 || u >= 2 * r) continue
          for (let channel = 0; channel < 3; channel++) {
            diff += Math.abs(
              part[(row * px * w + col) * 3 + channel] - reference[(v * 2 * r + u) * 3 + channel],
            )
            n++
          }
        }
      }
      expect(diff / n).toBeLessThan(0.35)
    }
  },
)
