import { mm, type Count } from '../core/model'
import { discCenter, eyeCamera, type CameraView } from './optics'

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const ramp = (x: number) => Math.min(1, Math.max(0, x))

// At this point the rays coincide with the close-up optics. Blend the two
// views of the moving wheel, both at exactly the same continuous phase.
export const slotFocus = 0.845
export function sightFade(travel: number) {
  const t = ramp((travel - slotFocus) / (1 - slotFocus))
  return t * t * (3 - 2 * t)
}

export function panoramic(aspect: number, height: number) {
  return aspect >= 2.38 && height <= 420
}

// Positions use the disc radius as one unit. In the demonstration the viewer
// sees the dark back at left and the reflected print at right. The glass turns
// on its pivots to bisect the angle from the disc to the viewer.
export function mirrorPose(count: Count, aspect: number, view: CameraView, viewportHeight: number) {
  const shown = view.mirror
  // Ease the last stretch to zero camera velocity as the rays meet. The
  // wheel keeps turning at the player's speed throughout the hand-off.
  const progress = ramp(view.travel / slotFocus)
  const finish = ramp((progress - 0.6) / 0.4)
  const approach = progress + 0.4 * finish * finish * (1 - finish)
  const gap = mm.mirrorGap
  const { radius, height, ratio, slotX, slotY } = eyeCamera(
    'disc',
    count,
    aspect,
    view.zoom,
    view.slow,
    view.instant,
  )
  const yaw = 0.695 * shown * (1 - approach)
  const pitch = mix(0.104, 0.111, shown) * (1 - approach)
  const discYaw = mix(0.13, Math.PI, shown)
  const back = Math.cos(discYaw - yaw) < 0
  const slide = (1 - shown) * (2.2 + 1.55 * aspect)
  // Reserve the top label and bottom row of controls even in a short stage.
  const compact = viewportHeight * aspect <= 655
  const margin = panoramic(aspect, viewportHeight) ? 14 : viewportHeight <= 255 ? 46 : compact ? 51 : 67
  const available = Math.max(0.52, 1 - (2 * margin) / viewportHeight)
  const framing = Math.max(1.628 / available, 2.46 / aspect)
  const initial = mix(Math.max(1.2625, 1.08 / aspect), framing, shown)
  // The back and virtual print planes are 2*gap apart. The line to the top
  // drawing goes through the slit one half-pitch to its left.
  // Put the opening in the middle of the field before the final zoom.
  const frameSlot = 1 - (1 - approach) ** 1.85
  const x = slotX * frameSlot
  const y = mix(-0.19, slotY, frameSlot)
  const z = mix(-0.61 * shown * gap, 0.02, approach)
  const shiftX = (slotX / (2 * gap)) * approach
  const shiftY = ((slotY - discCenter) / (2 * gap)) * approach
  // Pull the camera in from infinity. A finite viewpoint leaves a silver
  // margin between the edge of the more distant reflection and the frame.
  const depth = (2 * gap * ratio) / (1 - ratio)
  const inverse = mix(shown / 17.5, 1 / depth, approach)
  const distance = 1 / Math.max(0.0001, inverse)
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const ex = x + distance * (sy * cp + shiftX * cy - shiftY * sy * sp)
  const ey = y + distance * (sp + shiftY * cp)
  const ez = z + distance * (cy * cp - shiftX * sy - shiftY * cy * sp)
  // Direct the centre of the glass at the observer while the two toys are
  // side by side. The frame then settles parallel to the disc for the peek.
  const attenuate = (1 - approach) / Math.hypot(ex, ey, ez + gap)
  const nx = ex * attenuate,
    ny = ey * attenuate,
    nz = (ez + gap) * attenuate + 1 + approach
  const norm = Math.hypot(nx, ny, nz)
  const normal = { x: nx / norm, y: ny / norm, z: nz / norm }
  const size = initial * ((((0.5 * height) / radius) * ratio) / initial) ** (approach ** 1.5)
  return {
    shown,
    approach,
    yaw,
    pitch,
    discYaw,
    back,
    slide,
    initial,
    x,
    y,
    z,
    shiftX,
    shiftY,
    distance,
    size,
    inverse,
    ex,
    ey,
    ez,
    normal,
  }
}
export type MirrorPose = ReturnType<typeof mirrorPose>

// The 2D renderer and the grab gesture use the same off-axis projection
// as the perspective camera. Units are disc radii from the viewport centre.
export function project(p: MirrorPose, x: number, y: number, z: number) {
  const cy = Math.cos(p.yaw),
    sy = Math.sin(p.yaw),
    cp = Math.cos(p.pitch),
    sp = Math.sin(p.pitch)
  x -= p.x
  y -= p.y
  z -= p.z
  const xz = sy * x + cy * z
  const depth = xz * cp + y * sp
  const scale = 1 / Math.max(0.001, 1 - depth * p.inverse)
  return {
    x: (cy * x - sy * z - depth * p.shiftX) * scale,
    y: (xz * sp - y * cp + depth * p.shiftY) * scale,
    scale,
  }
}

export function reflect(p: MirrorPose, x: number, y: number, z: number) {
  const n = p.normal
  const d = 2 * ((x - p.slide) * n.x + y * n.y + (z + mm.mirrorGap) * n.z)
  return { x: x - d * n.x, y: y - d * n.y, z: z - d * n.z }
}
