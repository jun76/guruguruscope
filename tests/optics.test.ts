import { Vector3 } from 'three'
import { mirrorPose, project, reflect, slotFocus, sightFade } from '../src/art/mirrorPose'
import { reflectionMatrix } from '../src/art/standingMirror'
import { describe, expect, it } from 'vitest'
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { eyeCamera, trace, exposure, cutOffset, drumCenter, discCenter } from '../src/art/optics'
import { discOutline } from '../src/art/toys'
import { picture } from '../src/art/shapes'
import { counts, example, initialOptions, mm, reorder, samples, wrap } from '../src/core/model'
import { gifSamples, times, validateVideo, videoAccept } from '../src/core/media'
import { gifIndex, gifPatch, parseGif } from '../src/core/gif'
import { patches, twelve, single, tinyGif } from './browser/gif'
import { defaultSheet, layout, papers, printSvg, type Sheet } from '../src/core/print'
import { translations } from '../src/i18n'

const t = translations.ja
describe('media and motion', () => {
  it('handles the exact byte limit and wrong formats', () => {
    expect(validateVideo({ size: 10_000_000, type: 'video/mp4', name: 'clip.mp4' })).toBeNull()
    expect(validateVideo({ size: 10_000_001, type: 'video/mp4', name: 'clip.mp4' })).toBe('tooLarge')
    expect(validateVideo({ size: 10, type: 'text/plain', name: 'a.txt' })).toBe('badVideo')
    expect(validateVideo({ size: 0, type: 'video/quicktime', name: 'clip.mov' })).toBe('badVideo')
    expect(videoAccept.split(',')).toEqual(expect.arrayContaining(['.gif', 'image/gif']))
    expect(validateVideo({ size: 10_000_000, type: '', name: 'CLIP.GIF' })).toBeNull()
    expect(validateVideo({ size: 1, type: 'image/gif', name: 'clip' })).toBeNull()
    expect(validateVideo({ size: 10_000_001, type: 'image/gif', name: 'clip.gif' })).toBe('tooLarge')
  })
  it('samples one GIF loop by delay and preserves rounded 12 fps cycles', () => {
    const gif = parseGif(Uint8Array.from(patches).buffer)
    expect(gif.duration).toBe(0.8)
    expect(gif.frames.map(f => f.disposal)).toEqual([1, 3, 2, 1])
    expect(gifSamples(gif, 0, gif.duration, 8).map(f => f.index)).toEqual([0, 1, 1, 2, 3, 3, 3, 3])
    expect(gifSamples(gif, 0.1, 0.5, 8).map(f => f.index)).toEqual([1, 1, 1, 1, 2, 2, 3, 3])
    expect(gifIndex(gif, 0.299999)).toBe(1)
    expect(gifIndex(gif, 0.3)).toBe(2)
    const loop = parseGif(Uint8Array.from(twelve).buffer)
    expect(loop.duration).toBe(1)
    expect(gifSamples(loop, 0, 1, 12).map(f => f.index)).toEqual(Array.from({ length: 12 }, (_, i) => i))
    expect(parseGif(Uint8Array.from(single).buffer).duration).toBe(0.1)
    const fast = tinyGif(1, [
      [0, 1, 1, 1],
      [0, 2, 2, 1],
    ])
    expect(parseGif(Uint8Array.from(fast).buffer).duration).toBe(0.03)
  })
  it('builds isolated native bitmaps and rejects broken or unbounded GIF data', async () => {
    const gif = parseGif(Uint8Array.from(patches).buffer)
    const patch = gifPatch(gif, gif.frames[2])
    const pixel = await sharp(Buffer.from(await patch.arrayBuffer()))
      .ensureAlpha()
      .raw()
      .toBuffer()
    expect([...pixel]).toEqual([0, 0, 255, 255])
    const invalid = Uint8Array.from(single)
    const sizeOffset = parseGif(invalid.buffer).frames[0].start
    invalid.fill(255, sizeOffset, sizeOffset + 4)
    for (const data of [
      Buffer.from('not GIF'),
      invalid,
      single.subarray(0, 10),
      single.subarray(0, -4),
    ]) {
      expect(() => parseGif(Uint8Array.from(data).buffer)).toThrow('badGif')
    }
  })
  it('samples a half-open interval and wraps backward just like a wheel', () => {
    expect(times(1, 3, 8)).toEqual([1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75])
    for (const count of counts) {
      expect(times(0.03, 1, count)).toHaveLength(count)
      expect(wrap(-1, count)).toEqual(count - 1)
      expect(wrap(2 * count + 1, count)).toEqual(1)
    }
    expect(() => times(3, 3, 12)).toThrow()
    expect(() => times(1, NaN, 12)).toThrow()
    expect(() => times(-1, 2, 12)).toThrow()
  })
  it('reorders without duplicating or mutating the originals', () => {
    const frames = ['a', 'b', 'c', 'd']
    expect(reorder(frames, 0, 3)).toEqual(['b', 'c', 'd', 'a'])
    expect(reorder(frames, 2, 0)).toEqual(['c', 'a', 'b', 'd'])
    expect(reorder(frames, 2, 4)).toBe(frames)
    expect(frames).toEqual(['a', 'b', 'c', 'd'])
  })
  it('accepts an agent setup, ignores out-of-range inputs and agrees with agent.json', async () => {
    const setup = initialOptions('?mode=drum&source=images&frames=16')
    expect(setup).toEqual({ mode: 'drum', source: 'images', count: 16, sample: 'horse' })
    expect(initialOptions('?mode=x&frames=100&sample=evil&source=foo')).toEqual(initialOptions(''))
    const json = JSON.parse(await readFile('public/agent.json', 'utf8'))
    expect(json.query.frames).toEqual(counts)
    expect(json.query.view).toContain('mirror')
    expect(json.controls.angle).toBe('#view-angle')
    expect(json.output.mirror).toBe('#mirror')
    expect(json.diameterMm).toEqual(mm.diameter)
    expect(json.query.lang).toEqual(['ja', 'en', 'zh', 'ko'])
    expect(json.query.lang).toEqual(Object.keys(translations))
    expect(translations.en.play).toEqual('Spin')
    expect(translations.zh.play).toEqual('转起来')
  })
  it('keeps all translations and substitution tokens', () => {
    for (const [key, label] of Object.entries(translations.ja)) {
      expect(label, key).not.toMatch(/\p{Script=Han}/u)
      for (const translation of Object.values(translations)) {
        const s = translation[key as keyof typeof t]
        expect(s.trim()).not.toEqual('')
        expect(s, key).not.toMatch(/svg/i)
        expect(s.match(/\{\w+\}/g)).toEqual(label.match(/\{\w+\}/g))
      }
    }
  })
})

describe.each(counts)('%i frames', count => {
  const exampleFrames = example('horse', count)
  const job = { count, frames: exampleFrames, fit: 'contain' as const, sheet: defaultSheet, t }
  it('has no kanji in Japanese print templates', () => {
    for (const kind of ['disc', 'drum', 'cover', 'base'] as const)
      expect(printSvg({ ...job, kind })).not.toMatch(/\p{Script=Han}/u)
  })
  it('models the near and far walls at all eye distances', () => {
    for (const mode of ['disc', 'drum'] as const)
      for (const zoom of [0, 50, 100])
        for (const slow of [true, false]) {
          const cam = eyeCamera(mode, count, 1.5, zoom, slow)
          const centre = trace(cam, 0, 0),
            right = trace(cam, 0.08, 0)
          expect(centre.opening).toBeCloseTo(0)
          expect(centre.back).toBeCloseTo(0)
          expect(centre.margin).toBeGreaterThan(0)
          expect(centre.w).toBeCloseTo(mode === 'drum' ? drumCenter / mm.drumWall : discCenter)
          const sweep = (centre.half * 2 * Math.PI * mm.diameter[count]) / count
          expect(sweep).toBeCloseTo(mode === 'drum' ? mm.drumSlitWidth : mm.discSlitAngle * cam.radius)
          expect(right.opening).toBeGreaterThan(0)
          expect(right.back).toBeGreaterThan(right.opening)
          expect(right.half).toBeGreaterThan(0)
          for (const ray of [centre, right, trace(cam, -0.21, 0.05)]) {
            for (const time of [-1, -0.75, 0.053, 0.4, 1.259, count - 1]) {
              const mid = exposure(ray.opening, time)
              expect(Math.abs(mid - time)).toBeLessThanOrEqual(0.50000001)
              expect(exposure(ray.opening, time + count)).toBeCloseTo(mid + count, 8)
              expect(mid - ray.opening).toBeCloseTo(Math.round(mid - ray.opening))
            }
          }
          expect(exposure(right.opening, 0)).not.toBeCloseTo(exposure(centre.opening, 0), 6)
        }
  })
  it('keeps at least one actual slot in view on narrow and wide screens', () => {
    for (const mode of ['disc', 'drum'] as const)
      for (const aspect of [0.45, 1, 1.5, 3]) {
        const cam = eyeCamera(mode, count, aspect, 50, true)
        const strip = Array.from({ length: 501 }, (_, i) => trace(cam, i / 500 - 0.5, 0))
        for (let i = 0; i < 24; i++) {
          const tx = i / 24
          expect(
            strip.some(
              ray =>
                ray.edge >= 0 && ray.margin >= 0 && Math.abs(exposure(ray.opening, tx) - tx) < ray.half,
            ),
            mode + ' ' + aspect + ' ' + tx,
          ).toBe(true)
        }
      }
  })
  it('puts exactly one real slit per drawing in the outline and both strips', () => {
    expect(discOutline(count).match(/A500 500/g)).toHaveLength(count)
    const band = printSvg({ ...job, kind: 'drum' })
    expect(band.match(/class="slit"/g)).toHaveLength(count)
    expect(band.match(/class="cut-strip"/g)).toHaveLength(2)
    expect(band.match(/class="cut-strip" width="([^"]+)"/g)?.length).toBe(2)
    const w = Number(band.match(/class="cut-strip" width="([^"]+)"/)?.[1])
    expect(((w - mm.drumTab) * 2) / Math.PI).toBeCloseTo(mm.diameter[count], 7)
    const normal = printSvg({ ...job, kind: 'disc', sheet: { ...defaultSheet, mirror: false } })
    expect(normal).not.toContain('scale(-1 1)')
    expect(printSvg({ ...job, kind: 'disc' })).toContain('scale(-1 1)')
    expect(printSvg({ ...job, kind: 'base' })).not.toContain(t.cut)
    expect(() => printSvg({ ...job, kind: 'disc', frames: [] })).toThrow()
  })
  it('registers both halves of the wrap back to back, including tabs and cutouts', async () => {
    const strips = printSvg({ ...job, kind: 'drum' })
    const cover = printSvg({ ...job, kind: 'cover' })
    const left = (svg: string) => Number(svg.match(/id="strip-1" transform="translate\(([-.\d]+) /)?.[1])
    const centers = (svg: string) =>
      Array.from(
        svg.matchAll(/class="slit" x="([.\d]+)"/g),
        m => left(svg) + Number(m[1]) + mm.drumSlitWidth / 2,
      )
    const slots = centers(strips)
    const outer = centers(cover).reverse()
    expect(outer).toHaveLength(count)
    for (let i = 0; i < count; i++) expect(slots[i] + outer[i]).toBeCloseTo(0, 2)
    expect(left(cover) - left(strips)).toBeCloseTo(mm.drumTab, 6)
    expect(cover.match(/class="cut-strip" .*? x="-7"/g)).toHaveLength(2)
    expect((await sharp(Buffer.from(cover)).resize(480).toBuffer()).length).toBeGreaterThan(1000)
  })
  it('fits the same physical parts on every page with safe margins', () => {
    const sizes: Sheet[] = [
      ...Object.keys(papers).map(k => ({ ...defaultSheet, paper: k as keyof typeof papers })),
      { ...defaultSheet, paper: 'custom', width: 346.5, height: 489.6 },
      { ...defaultSheet, paper: 'custom', width: 530, height: 220 },
    ]
    for (const size of sizes)
      for (const enlarge of [false, true]) {
        const sheet = { ...size, enlarge }
        const band = layout('drum', count, sheet)!
        expect(layout('cover', count, sheet)).toEqual(band)
        const base = layout('base', count, sheet)!
        const disc = layout('disc', count, sheet)!
        expect(band.bandWidth).toBeLessThanOrEqual(band.width - 20)
        expect(2 * band.bandHeight + band.factor * 12).toBeLessThan(band.height - 20)
        expect(band.width).toBeGreaterThan(band.height)
        expect(disc.width).toBeLessThan(disc.height)
        expect(disc.diameter).toBeLessThan(disc.width - 20)
        expect(base.diameter).toEqual(band.diameter)
        if (!enlarge) expect(disc.diameter).toEqual(mm.diameter[count])
      }
    expect(layout('drum', count, { ...defaultSheet, paper: 'custom', width: 209 })).toBeNull()
    expect(layout('disc', count, { ...defaultSheet, paper: 'custom', height: 296 })).toBeNull()
  })
  it.each(samples)('renders %s as portable vector artwork at all counts', async name => {
    const frames = example(name, count)
    expect(new Set(frames.map(f => f.uri)).size).toBeGreaterThan(count * 0.6)
    for (const kind of ['disc', 'drum'] as const) {
      const svg = printSvg({ ...job, kind, frames })
      expect(svg).not.toMatch(/<script|NaN|undefined|blob:|file:|<image /)
      const image = await sharp(Buffer.from(svg)).resize(400).toBuffer()
      expect(image.byteLength).toBeGreaterThan(1000)
    }
  })
  it('keeps the seal’s flipper roots inside the chest throughout the loop', async () => {
    for (const frame of example('seal', count)) {
      const { data, info } = await sharp(Buffer.from(picture(frame.drawing!)))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      // In the 200-unit drawing, scan the shoulder from above. A dark flipper
      // at the silhouette would mean its root is poking through the back.
      let attached = 0
      for (let x = 78; x <= 112; x++) {
        for (let y = 135; y <= 165; y++) {
          const i = 4 * (y * info.width + x)
          if (data[i + 3] < 240 || data[i] > 40 || data[i + 1] > 79 || data[i + 2] > 110) continue
          expect(data[i - 2 * info.width * 4 + 3], frame.name).toBeGreaterThan(195)
          attached++
          break
        }
      }
      expect(attached, frame.name).toBeGreaterThan(15)
    }
  })
  it('has matching models with the materials needed to map drawings', async () => {
    for (const kind of ['disc', 'drum']) {
      const buffer = await readFile(`public/models/${kind}-${count}.glb`)
      expect(buffer.readUint32LE(8)).toEqual(buffer.length)
      const first = JSON.parse(buffer.subarray(20, 20 + buffer.readUint32LE(12)).toString())
      const materials: string[] = first.materials.map((m: { name: string }) => m.name)
      expect(materials).toContain(kind === 'disc' ? 'DiscArt' : 'DrumArt')
      if (kind === 'drum') expect(materials).toContain('DrumCover')
    }
  })
})

describe('standing mirror', () => {
  it('moves physical slots continuously while retaining the same illustration', () => {
    for (const drum of [false, true]) {
      const direction = drum ? -1 : 1
      const start = drum ? 0 : -0.5
      for (const cycle of [-1, 0, 1, 7, 11, 16]) {
        for (const step of [-0.43, -0.25, 0, 0.2, 0.48]) {
          const phase = cycle + step
          expect(exposure(0, phase)).toBe(cycle)
          expect(cutOffset(drum, start, phase)).toBeCloseTo(-direction * step)
          expect(cutOffset(drum, start + direction * step, phase)).toBeCloseTo(0)
        }
      }
    }
  })
  it('blends the close-up only once the viewing rays match', () => {
    expect(sightFade(0)).toEqual(0)
    expect(sightFade(slotFocus)).toEqual(0)
    expect(sightFade((slotFocus + 1) / 2)).toBeCloseTo(0.5)
    expect(sightFade(1)).toEqual(1)
  })
  it('loads the independent bracket, frame and glass from the Blender model', async () => {
    const bytes = await readFile('public/models/disc-mirror.glb')
    expect(bytes.readUInt32LE(8)).toEqual(bytes.length)
    const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
    const names = gltf.nodes.map((n: { name: string }) => n.name)
    expect(names).toEqual(expect.arrayContaining(['MirrorGlass', 'MirrorFrame', 'MirrorStand']))
    const surface = gltf.nodes.find((n: { name: string }) => n.name === 'MirrorGlass')
    const mesh = gltf.meshes[surface.mesh]
    const points = gltf.accessors[mesh.primitives[0].attributes.POSITION]
    expect(points.min[2]).toBeCloseTo(0)
    expect(points.max[2]).toBeCloseTo(0)
    expect(points.max[1]).toBeGreaterThanOrEqual(mm.mirrorAperture)
  })
  it('keeps the reflected spindle centred on narrow and wide stages', () => {
    const view = { mirror: 1, travel: 0, instant: 0, slow: false, zoom: 34 }
    for (const aspect of [0.75, 1.2, 2.5]) {
      const p = mirrorPose(12, aspect, view, 530)
      expect(p.back).toBe(true)
      const plane = new Vector3(0, 0, -mm.mirrorGap)
      const normal = new Vector3().copy(p.normal)
      expect(normal.length()).toBeCloseTo(1, 8)
      const m = reflectionMatrix(normal, plane)
      expect(m.determinant()).toBeCloseTo(-1)
      const center = project(p, 0, 0, -mm.mirrorGap)
      const image = reflect(p, 0, 0, 0)
      const rotor = project(p, image.x, image.y, image.z)
      expect(rotor.x).toBeCloseTo(center.x, 7)
      expect(rotor.y).toBeCloseTo(center.y, 7)
      expect(rotor.scale).toBeLessThan(center.scale)
      for (const v of [new Vector3(0, 0, 0), new Vector3(-0.14, 0.7, -0.02), plane]) {
        const gpu = v.clone().applyMatrix4(m)
        const cpu = reflect(p, v.x, v.y, v.z)
        expect(gpu.distanceTo(cpu)).toBeLessThan(1e-10)
        expect(gpu.applyMatrix4(m).distanceTo(v)).toBeLessThan(1e-10)
      }
    }
  })
  it('lands the camera on the same rays as the moving slit shader', () => {
    for (const count of counts)
      for (const zoom of [0, 34, 100])
        for (const aspect of [0.55, 1.1, 2.8])
          for (const slow of [true, false]) {
            const view = { mirror: 1, travel: 1, instant: slow ? 1 : 0, slow, zoom }
            const p = mirrorPose(count, aspect, view, 420)
            const cam = eyeCamera('disc', count, aspect, zoom, slow)
            for (const [u, v] of [
              [0, 0],
              [-0.18, 0.04],
              [0.14, -0.09],
            ]) {
              const nx = cam.slotX + (u * cam.width * cam.ratio) / cam.radius
              const ny = cam.slotY - (v * cam.height * cam.ratio) / cam.radius
              const near = project(p, nx, ny, 0.02)
              const art = reflect(
                p,
                (u * cam.width) / cam.radius,
                discCenter - (v * cam.height) / cam.radius,
                -0.02,
              )
              const far = project(p, art.x, art.y, art.z)
              const glass = project(
                p,
                cam.glass.x + u * cam.glass.width,
                cam.glass.y - v * cam.glass.height,
                -mm.mirrorGap,
              )
              for (const point of [near, glass, far]) {
                expect(point.x / (p.size * 2 * aspect)).toBeCloseTo(u, 7)
                expect(point.y / (p.size * 2)).toBeCloseTo(v, 7)
              }
            }
          }
  })
})
