// CPU projection for browsers without WebGL 2. Cache the expensive ray/cylinder
// intersections and the light falloff. A frame then only moves the two papers.
import { mm } from '../core/model'
import { cutOffset, eyeCamera, exposure, trace, type View } from './optics'
import { tau } from './shapes'
import type { Surface } from './surface'

// Packed RGB interpolation avoids allocating a new array per sampled pixel.
function blend(a: number, b: number, f: number) {
  const weight = (f * 256) | 0
  const rb = (((a & 0xff00ff) * (256 - weight) + (b & 0xff00ff) * weight) >>> 8) & 0xff00ff
  const g = (((a & 0xff00) * (256 - weight) + (b & 0xff00) * weight) >>> 8) & 0xff00
  return rb | g
}
function pixels(source: HTMLCanvasElement) {
  const { width, height } = source
  const { data } = source.getContext('2d')!.getImageData(0, 0, width, height)
  const color = (i: number) => data[i] * 65536 + data[i + 1] * 256 + data[i + 2]
  return (u: number, v: number) => {
    if (v < 0 || v >= 1) return 0x061b29
    const x = Math.max(0, (u - Math.floor(u)) * width - 0.5)
    const y = Math.max(0, v * height - 0.5)
    const ix = x | 0,
      iy = y | 0
    const pos = 4 * (ix + iy * width)
    const next = iy + 1 < height ? pos + 4 * width : pos
    const step = ix + 1 < width ? 4 : 0
    return blend(
      blend(color(pos), color(pos + step), x - ix),
      blend(color(next), color(next + step), x - ix),
      y - iy,
    )
  }
}
function silver(x: number, y: number) {
  const r = Math.hypot(x, y)
  if (r > 1.212) return 0x0e253a
  if (r > 1.16) return 0xecab49
  if (r > 1.115) {
    if (Math.abs(r - 1.138) < 0.012 && Math.sin(48 * Math.atan2(x, y)) > 0.85) return 0xffdf73
    return 0xd33c24
  }
  if (r > 1.095) return 0xeab859
  if (r > mm.mirrorAperture + 0.024) return 0x127677
  if (r > mm.mirrorAperture) return 0xffc754
  return blend(0x48859a, 0xaadae6, 0.5 + 0.47 * y)
}

function projection(s: Surface, width: number, height: number, view: View) {
  const cam = eyeCamera(s.mode, s.count, width / height, view.zoom, view.slow)
  const stride = cam.drum ? 9 : 11
  const map = new Float32Array(width * height * stride)
  for (let y = 0, i = 0; y < height; y++) {
    const sy = (y + 0.5) / height - 0.5
    for (let x = 0; x < width; x++) {
      const sx = (x + 0.5) / width - 0.5
      const ray = trace(cam, sx, sy)
      map[i++] = ray.opening
      map[i++] = ray.half
      map[i++] = ray.face
      map[i++] = ray.v
      map[i++] = ray.margin
      map[i++] = ray.back
      map[i++] = ray.w
      map[i++] = ray.edge
      map[i++] = Math.max(0.32, 1 - Math.max(0, sx * sx * 3 + sy * sy * 3.8 - 0.42) * 0.47)
      if (!cam.drum) {
        const mx = cam.glass.x + sx * cam.glass.width
        const my = cam.glass.y - sy * cam.glass.height
        const diag = (mx - 0.54 * my) / mm.mirrorAperture + 0.4
        map[i++] = silver(mx, my)
        map[i++] =
          mx * mx + my * my > mm.mirrorAperture ** 2
            ? 0
            : Math.abs(diag + 0.64) < 0.1
              ? 0.15
              : Math.abs(diag + 0.446) < 0.022
                ? 0.12
                : Math.abs(diag - 0.8) < 0.054
                  ? 0.09
                  : 0.024
      }
    }
  }
  return map
}
function makeReader(s: Surface) {
  const { count, mode } = s
  const drum = mode === 'drum'
  const slit = drum
    ? (mm.drumSlitWidth * count) / (tau * mm.diameter[count])
    : (count * mm.discSlitAngle * 0.5) / tau
  const art = pixels(s.artwork)
  const wrap = s.cover && pixels(s.cover)
  const dark = 0x081d2a,
    gold = 0xc08643
  const top = drum ? mm.drumSlitTop / mm.drumWall : 1 - mm.discSlitDepth
  const bottom = drum ? mm.drumSlitBottom / mm.drumWall : 1
  return (frame: ImageData, map: Float32Array, phase: number, slow: boolean) => {
    const out = frame.data
    const stride = drum ? 9 : 11
    for (let i = 0, j = 0; i < map.length; i += stride, j += 4) {
      const a = map[i],
        half = map[i + 1],
        v = map[i + 3],
        margin = map[i + 4],
        w = map[i + 6],
        edge = map[i + 7]
      const t = exposure(a, phase)
      const diff = Math.abs(phase - t) - half
      const outer = map[i + 2] - phase
      const open = margin >= 0 && edge >= 0 && half > 0 && (!slow || diff <= 0)
      let color = dark
      let light = map[i + 8]
      if (open || (!drum && edge < 0 && slow)) {
        const angle = map[i + 5]
        const border = drum ? w < 0.47 : w > 0.904 || w < 0.446
        const when = slow || border ? phase : t
        if (drum) {
          if (w < 1) color = art((angle + when + 0.5) / count, w)
          else if (w < 1.07) color = 0x10334a
        } else {
          const turn = ((angle - when) * tau) / count
          color =
            w < 1 ? art(0.5 + 0.5 * w * Math.sin(turn), 0.5 - 0.5 * w * Math.cos(turn)) : map[i + 9]
        }
        // Cut the live far paper only after sampling the persistent drawing.
        if (w > top && w < bottom) {
          const d = Math.abs(cutOffset(drum, angle, phase)) - slit
          if (d < 0.009) {
            const lip = Math.min(1, Math.max(0, (0.009 - d) / 0.006))
            color = blend(color, drum ? gold : dark, 0.66 * lip)
            if (d < 0.003)
              color = blend(color, drum ? 0x061523 : map[i + 9], Math.min(1, (0.003 - d) / 0.006))
          }
        }
        if (!drum) color = blend(color, 0xdaf9ff, map[i + 10])
        if (!slow) {
          const glint = Math.max(0, 1 - Math.abs(diff - 0.009) * 30)
          const shadow = Math.max(0, 1 - Math.abs(diff - 0.061) * 12)
          const nearRim = Math.max(0, 1 - margin * 0.13)
          color = blend(color, gold, glint * (0.07 + 0.18 * nearRim))
          light *= 0.982 - 0.113 * shadow + 0.039 * Math.max(0, 1 - Math.abs(phase - t) * 9)
        }
      } else if (edge >= 0) {
        if (diff < 0.016 && margin >= 0 && diff > 0) color = gold
        else if (wrap) color = wrap((outer + 0.5) / count, v)
        else {
          const dist = (Math.abs(phase - t) * tau) / count
          const dx = ((0.5 - Math.abs(phase - t)) * 0.626 * tau) / count,
            dy = Math.abs(v - 0.626)
          const star = Math.max(dx, dy) + Math.min(dx, dy) * 2.95 < 0.046
          color = v > 0.956 ? 0xa34228 : v > 0.725 ? 0x11384e : 0x154452
          if (
            star ||
            Math.abs(v - 0.7215) < 0.005 ||
            Math.abs(v - 0.691) < 0.003 ||
            v > 0.983 ||
            (v > 0.815 && v < 0.97 && Math.abs(dist - 0.034) < 0.003)
          )
            color = 0xfab651
        }
        light *= slow ? 0.92 : 0.69
      } else if (!drum) {
        color = map[i + 9]
        light *= 0.84
      }
      out[j] = (color >> 16) * light
      out[j + 1] = ((color >> 8) & 255) * light
      out[j + 2] = (color & 255) * light
      out[j + 3] = 255
    }
  }
}

type Cache = {
  surface: Surface
  read: ReturnType<typeof makeReader>
  key: string
  map: Float32Array
  frame: ImageData
  layer?: HTMLCanvasElement
}
const caches = new WeakMap<HTMLCanvasElement, Cache>()
export function dropSight(canvas: HTMLCanvasElement) {
  caches.delete(canvas)
}
export function drawSight(
  canvas: HTMLCanvasElement,
  surface: Surface,
  phase: number,
  view: View,
  fade: number,
) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const scale = Math.min(devicePixelRatio, Math.sqrt(252000 / (w * h)))
  const width = Math.round(w * scale),
    height = Math.round(h * scale)
  const ctx = canvas.getContext('2d')!
  const key = [width, height, view.zoom, view.slow].join('/')
  let cache = caches.get(canvas)
  if (!cache || cache.surface !== surface || cache.key !== key) {
    const read = cache?.surface === surface ? cache.read : makeReader(surface)
    cache = {
      surface,
      read,
      key,
      map: projection(surface, width, height, view),
      frame: ctx.createImageData(width, height),
    }
    caches.set(canvas, cache)
  }
  cache.read(cache.frame, cache.map, phase, view.slow)
  if (fade < 1) {
    // Keep the full-resolution physical slit while the integrated image
    // comes into view. putImageData itself does not respect globalAlpha.
    if (!cache.layer) {
      cache.layer = document.createElement('canvas')
      cache.layer.width = width
      cache.layer.height = height
    }
    cache.layer.getContext('2d')!.putImageData(cache.frame, 0, 0)
    ctx.save()
    ctx.globalAlpha = fade
    ctx.drawImage(cache.layer, 0, 0, canvas.width, canvas.height)
    ctx.restore()
  } else {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    ctx.putImageData(cache.frame, 0, 0)
  }
}
