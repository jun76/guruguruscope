// Dimensions and film coordinates are in mm. Time is measured in slit pitches,
// so phase 1 means that the next opening has just crossed the centre ray.
import { mm, type Count, type Mode } from '../core/model'
import { tau } from './shapes'

export type Optics = 'eye' | 'slow' | 'picture'
export type CameraView = { zoom: number; slow: boolean; travel: number; instant: number; mirror: number }
export type View = CameraView & { playing: boolean }
export const drumCenter = mm.drumPictureCenter
export const discCenter = mm.discPictureRadius
const slotCenter = (mm.drumSlitTop + mm.drumSlitBottom) / 2
const slotRadius = 1 - mm.discSlitDepth / 2

// Half angle of the actual cut at this radius or height. For the disc,
// intersect a circle with the straight line from the V tip to the rim.
const tip = 1 - mm.discSlitDepth
const mouth = mm.discSlitAngle / 2
const flank = Math.atan2(Math.sin(mouth), Math.cos(mouth) - tip)
const offset = tip * Math.sin(flank)
export function discHalf(radius: number) {
  return radius <= tip ? 0 : radius >= 1 ? mouth : flank - Math.asin(offset / radius)
}
export function drumHalf(count: Count, height: number) {
  return (
    (mm.drumSlitWidth / mm.diameter[count]) * Math.max(0, 1 - Math.max(0, height) / mm.drumSlitBottom)
  )
}

export function eyeCamera(
  mode: Mode,
  count: Count,
  aspect: number,
  zoom: number,
  slow: boolean,
  instant = slow ? 1 : 0,
) {
  const radius = mm.diameter[count] / 2
  const inner = radius * mm.drumInnerRadiusRatio
  const f = zoom / 100
  const drum = mode === 'drum'
  const blend = (eye: number, frame: number) => eye + (frame - eye) * instant
  const distance = radius * blend(2.65 - 2.28 * f, 2.35)
  const z = radius + distance
  const slope = (drumCenter - slotCenter) / (radius + inner)
  const eye = slotCenter - slope * distance
  const depth = z + inner
  // The image in a plane mirror is as far behind it as the disc is in front.
  const mirrorGap = radius * blend(mm.mirrorGap, 1.3)
  const ratio = drum ? distance / depth : distance / (distance + 2 * mirrorGap)
  // Pull back for the single-instant demonstration. Even a narrow phone
  // should show an opening sweeping past, including between two frames.
  const pitch = (tau * radius * (drum ? 1 : slotRadius)) / count
  const h = drum ? 96 - 54 * f : radius * (1.14 - 0.62 * f)
  const minWidth = (pitch * (drum ? 1.18 : 1.48)) / ratio
  const height = blend(
    Math.max(h, (drum ? 43 : radius * 0.58) / aspect),
    Math.max(minWidth / aspect, drum ? 108 : radius * 1.35),
  )
  const width = aspect * height
  const units = count / tau
  const slotX = slotRadius * Math.sin(-Math.PI / count),
    slotY = slotRadius * Math.cos(Math.PI / count)
  // Interpolate between the near and virtual planes to find the footprint
  // of each pixel on the glass. The model's back face lies at z=0.02.
  const glassT = 0.5 + 0.01 / mm.mirrorGap
  const glassScale = (ratio * (1 - glassT) + glassT) / radius
  const glass = {
    x: slotX * (1 - glassT),
    y: slotY * (1 - glassT) + discCenter * glassT,
    width: width * glassScale,
    height: height * glassScale,
  }
  return {
    drum,
    count,
    units,
    width,
    height,
    radius,
    inner,
    z,
    slope,
    eye,
    depth,
    ratio,
    slotX,
    slotY,
    glass,
  }
}

type Camera = ReturnType<typeof eyeCamera>
export type Ray = {
  opening: number // phase of the centre of the slit as seen from this pixel
  half: number // half the time it stays open, including wall thickness
  face: number // phase of the outer surface
  v: number // position on the front (height or radius)
  margin: number // signed distance to the ends of a slit, in mm
  back: number // position on the artwork (in pitches)
  farHalf: number // half width of the V on the artwork, in pitches
  w: number // height or radius at the far surface
  edge: number // visible chord or distance to the rim
}

// The same mapping is used by the GPU mesh and the Canvas fallback. x, y are
// normalised screen coordinates in [-.5, .5], positive right and down.
export function trace(cam: Camera, x: number, y: number): Ray {
  const { radius: r, inner, z, units } = cam
  x *= cam.width
  y *= cam.height
  if (cam.drum) {
    // Ray (a*t, eye + b*t, z-t) meets two concentric cylinders. It has to
    // clear the opening on *both* sides of the near wall to reach the art.
    const a = x / cam.depth,
      b = cam.slope + y / cam.depth
    const k = 1 + a * a,
      p = (a * z) ** 2
    const outerRoot = Math.sqrt(Math.max(0, k * r * r - p))
    const innerRoot = Math.sqrt(Math.max(0, k * inner * inner - p))
    const front = (z - outerRoot) / k,
      inv = (z - innerRoot) / k,
      far = (z + innerRoot) / k
    const face = Math.atan2(a * front, z - front) * units
    const exit = Math.atan2(a * inv, z - inv) * units
    const top = cam.eye + b * front,
      bottom = cam.eye + b * inv
    const nearWidth = drumHalf(cam.count, top) * units
    const exitWidth = drumHalf(cam.count, bottom) * units
    const left = Math.max(face - nearWidth, exit - exitWidth)
    const right = Math.min(face + nearWidth, exit + exitWidth)
    const farHeight = cam.eye + b * far
    return {
      opening: (left + right) / 2,
      half: (right - left) / 2,
      face,
      v: top / mm.drumWall,
      margin: mm.drumSlitBottom - Math.max(top, bottom),
      back: Math.atan2(a * far, far - z) * units,
      farHalf: drumHalf(cam.count, farHeight) * units,
      w: farHeight / mm.drumWall,
      edge: (k * inner * inner - p) / (inner * inner),
    }
  }
  // Look through the opening immediately to the left of the top drawing.
  // Offset the eye horizontally so the centre ray meets its mirror image.
  const nx = cam.slotX + (cam.ratio * x) / r
  const ny = cam.slotY - (cam.ratio * y) / r
  const face = Math.atan2(nx, ny) * units + 0.5
  const v = Math.hypot(nx, ny)
  const fy = discCenter - y / r
  const w = Math.hypot(x / r, fy)
  return {
    opening: face,
    half: discHalf(v) * units,
    face,
    v,
    margin: (v - (1 - mm.discSlitDepth)) * r,
    back: Math.atan2(x / r, fy) * units,
    farHalf: discHalf(w) * units,
    w,
    edge: 1 - v,
  }
}

// Signed distance in pitches from a cut in the reflected disc or far wall.
// The far side of a cylinder moves opposite the near side. The mirror image
// moves with the back of the wheel, with slits halfway between drawings.
export function cutOffset(drum: boolean, angle: number, phase: number) {
  const u = drum ? angle + phase : angle - phase + 0.5
  return u - Math.round(u)
}

// While playing, drawings retain an exposure over a one-pitch window.
// A still drawing uses the same rotor phase as its printed panel and slots.
export function exposure(opening: number, phase: number) {
  return opening + Math.floor(phase - opening + 0.5)
}
