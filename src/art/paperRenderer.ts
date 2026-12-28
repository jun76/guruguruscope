// Canvas projection for browsers without WebGL 2 or when 3D resources fail.
import type { Surface } from './surface'
import type { View } from './optics'
import { mirrorPose, project, reflect, type MirrorPose } from './mirrorPose'
import { discOutline } from './toys'
import { mm, wrap } from '../core/model'
import { tau } from './shapes'

type Ctx = CanvasRenderingContext2D
function oval(c: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient) {
  c.fillStyle = fill
  c.beginPath()
  c.ellipse(x, y, w, h, 0, 0, tau)
  c.fill()
}
function enamel(c: Ctx, r: number, colors: string[]) {
  const g = c.createLinearGradient(-r, 0, r, 0)
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
  return g
}
function foot(c: Ctx, y: number, drum: boolean) {
  c.save()
  c.translate(0, y)
  const metal = enamel(c, 0.06, ['#843918', '#ffdf79', '#fff9bb', '#dc8817', '#9c451a'])
  const red = enamel(c, 0.45, ['#782520', '#ee5731', '#f67f3b', '#cd301c', '#88201a'])
  const dy = drum ? 0.185 : 0.047
  c.fillStyle = metal
  c.fillRect(-0.054, drum ? -0.7 : -1.2, 0.108, drum ? 0.7 : 1.2)
  oval(c, 0, 0, 0.45, dy, '#6c2619')
  oval(c, 0, -0.025, 0.45, dy, '#ffc75f')
  oval(c, 0, -0.055, 0.43, dy, red)
  oval(c, 0, -0.085, 0.352, dy * 0.8, '#ffd970')
  oval(c, 0, -0.102, 0.34, dy * 0.78, red)
  oval(c, 0, -0.133, 0.14, dy * 0.45, metal)
  oval(c, 0, -0.18, 0.1, 0.045, '#16767c')
  if (drum) oval(c, 0, -0.34, 0.094, 0.155, '#168282')
  oval(c, 0, -0.217, 0.073, 0.022, metal)
  c.restore()
}
const paths = new Map<number, Path2D>()
// Downsample once so the reflected image stays legible when the canvas is
// small. The original pixels are still used for the close-up.
const thumbnails = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
function miniature(artwork: HTMLCanvasElement) {
  const cached = thumbnails.get(artwork)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 384
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(artwork, 0, 0, 384, 384)
  thumbnails.set(artwork, canvas)
  return canvas
}

function star(c: Ctx, x: number, y: number, r: number, points = 4) {
  c.fillStyle = '#ffce61'
  c.beginPath()
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points,
      size = i % 2 ? r * 0.4 : r
    c.lineTo(x + Math.sin(a) * size, y - Math.cos(a) * size)
  }
  c.closePath()
  c.fill()
}
function ring(c: Ctx, r: number, stroke: string, width: number) {
  c.beginPath()
  c.arc(0, 0, r, 0, tau)
  c.strokeStyle = stroke
  c.lineWidth = width
  c.stroke()
}

function backPaper(c: Ctx, s: Surface) {
  const g = c.createRadialGradient(500, 500, 0, 500, 500, 505)
  g.addColorStop(0, '#0f283d')
  g.addColorStop(0.52, '#154b57')
  g.addColorStop(1, '#0b2239')
  c.fillStyle = g
  c.fillRect(0, 0, 1000, 1000)
  c.translate(500, 500)
  ring(c, 492, '#e69c40', 17)
  ring(c, 485, '#a63b26', 11)
  ring(c, 361, '#e8a333', 5)
  ring(c, 346, '#9b5a33', 3)
  ring(c, 123, '#189695', 6)
  ring(c, 117, '#de9a3a', 4)
  for (let i = 0; i < s.count; i++) {
    star(c, 0, -313, 22)
    oval(c, 0, -485, 5, 5, '#ffe383')
    c.rotate(Math.PI / s.count)
    c.fillStyle = '#ce8d3b'
    for (const x of [-1, 1]) {
      c.beginPath()
      c.moveTo(x * 13, -408)
      c.lineTo(x * 15, -485)
      c.lineTo(x * 18, -485)
      c.lineTo(x * 16, -408)
      c.fill()
    }
    c.rotate(Math.PI / s.count)
  }
}
function disk(c: Ctx, s: Surface, theta: number, back: boolean) {
  const path = paths.get(s.count) ?? new Path2D(discOutline(s.count))
  paths.set(s.count, path)
  c.save()
  c.rotate(theta)
  c.scale(0.002, 0.002)
  c.translate(-500, -500)
  c.strokeStyle = '#be7125'
  c.lineWidth = 6
  c.stroke(path)
  c.clip(path)
  if (back) backPaper(c, s)
  else {
    const matrix = c.getTransform()
    const image = Math.hypot(matrix.c, matrix.d) < 0.38 ? miniature(s.artwork) : s.artwork
    c.imageSmoothingQuality = 'medium'
    c.drawImage(image, 0, 0, 1000, 1000)
  }
  c.restore()
  const g = c.createRadialGradient(-0.02, -0.034, 0.004, 0, 0, 0.09)
  g.addColorStop(0, '#fffbcf')
  g.addColorStop(0.45, '#ffcb48')
  g.addColorStop(1, '#a84813')
  oval(c, 0, 0.003, back ? 0.169 : 0.126, back ? 0.169 : 0.126, '#cb6726')
  oval(c, 0, 0, back ? 0.165 : 0.112, back ? 0.165 : 0.112, '#ffcd58')
  oval(c, 0, 0, back ? 0.151 : 0.095, back ? 0.151 : 0.095, '#d43828')
  if (back) oval(c, 0, 0, 0.104, 0.104, '#0a2a3a')
  oval(c, 0, 0, 0.077, 0.077, g)
  c.rotate(theta)
  c.fillStyle = '#813211'
  c.fillRect(-0.015, -0.003, 0.03, 0.006)
}

function frame(c: Ctx) {
  for (const x of [-1.307, 1.307]) {
    c.save()
    c.translate(x, 0)
    const brass = enamel(c, 0.068, ['#ac591a', '#ffda6b', '#fffac8', '#bc631b'])
    const red = enamel(c, 0.065, ['#80191a', '#f56234', '#b62116'])
    c.fillStyle = red
    c.fillRect(-0.048, -0.209, 0.096, 1.5)
    for (const h of [-0.19, 0.135, 1.037]) oval(c, 0, h, 0.075, 0.05, brass)
    oval(c, 0, -0.016, 0.076, 0.135, '#217777')
    oval(c, 0, 0, 0.07, 0.07, brass)
    oval(c, 0, 0, 0.043, 0.043, '#c0371c')
    oval(c, 0, 1.16, 0.092, 0.115, '#187573')
    oval(c, 0, 1.317, 0.225, 0.05, '#741a19')
    oval(c, 0, 1.285, 0.222, 0.053, '#f5b954')
    oval(c, 0, 1.257, 0.193, 0.049, '#d23820')
    oval(c, 0, 1.228, 0.145, 0.031, brass)
    c.restore()
  }
  const trim = enamel(c, 1.21, ['#aa591b', '#fff299', '#eda131', '#ffea9b', '#b67128'])
  c.fillStyle = trim
  c.fillRect(-1.26, -0.035, 2.52, 0.07)
  oval(c, 0, 0, 1.212, 1.212, trim)
  ring(c, 1.138, '#d73f23', 0.051)
  ring(c, 1.08, '#147370', 0.03)
  for (let i = 0; i < 48; i++) {
    if (i % 4 === 0) star(c, 0, -1.138, 0.033)
    else oval(c, 0, -1.138, 0.014, 0.014, '#ffdf81')
    c.rotate(tau / 48)
  }
  oval(c, 0, -1.275, 0.115, 0.115, '#ffcc58')
  oval(c, 0, -1.275, 0.088, 0.088, '#147370')
  star(c, 0, -1.275, 0.083, 5)
  const g = c.createLinearGradient(0, -1, 0, 1)
  g.addColorStop(0, '#acdce5')
  g.addColorStop(1, '#48849e')
  oval(c, 0, 0, mm.mirrorAperture, mm.mirrorAperture, g)
  c.clip()
}

// Project the disc and its image onto their own tangent planes. The virtual
// copy is clipped at the glass aperture, so both the cutouts and the stand
// disappear naturally behind the rim during the turn.
function showDisc(c: Ctx, s: Surface, theta: number, p: MirrorPose) {
  const root = c.getTransform()
  const cs = Math.cos(p.discYaw),
    sn = Math.sin(p.discYaw)
  function wheel(reflected: boolean) {
    const back = reflected ? cs > 0 : p.back
    const dir = p.back ? -1 : 1
    function at(x: number, y: number, z: number) {
      const ax = cs * x * dir + sn * z,
        az = -sn * x * dir + cs * z
      if (!reflected) return project(p, ax, y, az)
      const v = reflect(p, ax, y, az)
      return project(p, v.x, v.y, v.z)
    }
    function support() {
      const hub = at(0, 0, -0.128)
      c.save()
      c.translate(hub.x, hub.y)
      c.scale(hub.scale, hub.scale * Math.cos(p.pitch))
      foot(c, 1.35, false)
      if (back) {
        oval(c, 0, 0, 0.077, 0.077, '#ffc34a')
        oval(c, 0, 0, 0.045, 0.045, '#bf3925')
      }
      c.restore()
    }
    if (!back) support()
    const z = back ? -0.02 : 0.02
    const mid = at(0, 0, z),
      x = at(0.01, 0, z),
      y = at(0, -0.01, z)
    c.save()
    c.transform(
      (x.x - mid.x) * 100,
      (x.y - mid.y) * 100,
      (y.x - mid.x) * 100,
      (y.y - mid.y) * 100,
      mid.x,
      mid.y,
    )
    disk(c, s, theta, back)
    c.restore()
    if (back) support()
  }
  if (p.shown) {
    c.save()
    const n = p.normal,
      h = Math.hypot(n.x, n.z)
    const mid = project(p, p.slide, 0, -mm.mirrorGap)
    const x = project(p, p.slide + (n.z / h) * 0.01, 0, -mm.mirrorGap - (n.x / h) * 0.01)
    const y = project(
      p,
      p.slide + ((n.x * n.y) / h) * 0.01,
      -h * 0.01,
      -mm.mirrorGap + ((n.z * n.y) / h) * 0.01,
    )
    c.transform(
      (x.x - mid.x) * 100,
      (x.y - mid.y) * 100,
      (y.x - mid.x) * 100,
      (y.y - mid.y) * 100,
      mid.x,
      mid.y,
    )
    frame(c)
    const glass = c.getTransform()
    c.setTransform(root)
    wheel(true)
    c.setTransform(glass)
    c.fillStyle = '#d4f9ff14'
    c.fillRect(-1.2, -1.2, 2.4, 2.4)
    c.transform(1, 0, -0.54, 1, -p.slide * 0.55, 0)
    c.fillStyle = '#e2fcff3b'
    c.fillRect(-0.74, -1.2, 0.207, 2.4)
    c.fillRect(-0.45, -1.2, 0.05, 2.4)
    c.fillStyle = '#ffffff1f'
    c.fillRect(0.765, -1.2, 0.102, 2.4)
    c.restore()
  }
  wheel(false)
}
function drum(c: Ctx, s: Surface, phase: number, side: number, span: number) {
  const wall = (2 * mm.drumWall) / mm.diameter[s.count]
  const angle = Math.atan(wall * 0.57) + 0.056 + 0.26 * side
  const dy = Math.sin(angle),
    dx = Math.cos(angle)
  const h = wall * dx
  const k = 2.525 / Math.max(2.16, (wall + 0.756) * dx + 1.47 * dy + 0.2)
  c.scale(k, k)
  c.translate(0, ((wall - 0.756) / 2 + 0.26 * Math.tan(angle)) * dx)
  foot(c, 0.72 * dx, true)
  oval(c, 0, 0.035, 1.012, dy + 0.023, '#ae6521')
  oval(c, 0, 0.017, 1.01, dy + 0.014, '#ffca61')
  oval(c, 0, 0, 1, dy, '#10283a')
  const slices = Math.ceil(span * 0.85)
  const scroll = phase / s.count
  // A vertical line through the projected ellipse intersects the far and near walls.
  for (const front of [false, true]) {
    const bitmap = front ? s.cover! : s.artwork
    for (let j = 0; j < slices; j++) {
      const x = ((j + 0.5) * 2) / slices - 1
      const a = Math.asin(x) / tau
      const y = Math.sqrt(1 - x * x) * dy * (front ? 1 : -1) - h
      const u = wrap((front ? a - scroll + 0.5 : a + scroll) + 0.5 / s.count, 1)
      const w = 2 / slices + 0.004
      const sx = u * bitmap.width
      const sw = Math.max(1, bitmap.width / slices / 2)
      const slice = (top: number, bottom: number) =>
        c.drawImage(
          bitmap,
          sx,
          top * bitmap.height,
          sw,
          (bottom - top) * bitmap.height,
          x - w / 2,
          y + h * top,
          w,
          (bottom - top) * h,
        )
      const slot =
        Math.abs(((u * s.count) % 1) - 0.5) < (mm.drumSlitWidth * s.count) / (tau * mm.diameter[s.count])
      if (slot) {
        slice(0, mm.drumSlitTop / mm.drumWall)
        slice(mm.drumSlitBottom / mm.drumWall, 1)
      } else slice(0, 1)
    }
  }
  c.lineWidth = 0.016
  c.strokeStyle = '#f8c25d'
  c.beginPath()
  c.ellipse(0, -h, 1, dy, 0, 0, tau)
  c.stroke()
}
export function drawPaper(
  canvas: HTMLCanvasElement,
  s: Surface,
  phase: number,
  side: number,
  view: View,
) {
  const pixel = Math.min(2, devicePixelRatio)
  const w = Math.round(canvas.clientWidth * pixel),
    h = Math.round(canvas.clientHeight * pixel)
  if (!w || !h) return
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  ctx.translate(w / 2, h / 2)
  if (s.mode === 'disc') {
    const p = mirrorPose(s.count, w / h, view, canvas.clientHeight)
    const k = h / (2 * p.size)
    ctx.scale(k, k)
    showDisc(ctx, s, (phase * tau) / s.count, p)
  } else {
    const k = Math.min(h / 2.525, w / 2.16)
    ctx.scale(k, k)
    drum(ctx, s, phase, side, k * 2)
  }
  ctx.restore()
}
