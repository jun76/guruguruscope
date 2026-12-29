import { num, tau } from '../art/shapes'
import { mm, type Count } from './model'

// Dimensions before the common paper / giant scale. The insert sits flush
// with the lower edge and leaves a little daylight below every V.
export const insertTop = mm.drumSlitBottom + 1
export const insertHeight = mm.drumWall - insertTop
export const armAngles = [0, 120, 240] as const

export function bandPattern(count: Count) {
  const radius = mm.diameter[count] / 2
  const pitch = (tau * radius) / count
  const foot = mm.drumFoot
  const tabWidth = Math.min(26, radius * 0.44)
  // The free edge folds onto a smaller circle. Keep it broad enough for
  // a staple, even on the smallest drum.
  const tipWidth = tabWidth * (1 - foot / radius) - 0.6
  const armWidth = Math.min(42, radius * 0.6)
  const holeRadius = radius - foot - 7
  return { radius, pitch, length: pitch * (count / 2), foot, tabWidth, tipWidth, armWidth, holeRadius }
}

export function bandPiece(count: Count, row: number, giant: boolean, cover = false) {
  const { pitch } = bandPattern(count)
  const sections = giant ? 4 : 2
  // Split on whole frames, including 3 + 2 + 3 + 2 for a ten-frame giant.
  const start = Math.round((row * count) / sections)
  const end = Math.round(((row + 1) * count) / sections)
  const n = end - start
  const len = n * pitch
  // The feet are independent of the frame count. Offset the tripod from
  // the seams, then reflect each individual strip for its reverse side.
  const offset = giant ? 15 : 30
  const tabs = armAngles
    .map(angle => ((angle + offset) / 360) * count)
    .filter(x => x >= start && x < end)
    .map(x => (cover ? end - x : x - start) * pitch)
    .sort((a, b) => b - a)
  return { sections, start, n, len, tabs }
}

// One continuous scissor cut. Each end follows the real drum radius.
// Parallel sides and rounded valleys leave the full bridge width intact
// and give access from the sides without punching out any windows.
export function baseOutline(count: Count) {
  const { radius: r, armWidth } = bandPattern(count)
  const w = armWidth / 2
  const shoulder = w - 2
  const cap = Math.sqrt(r * r - shoulder * shoulder)
  const corner = w / Math.sqrt(3)
  const neck = corner + w * 0.68
  function point(i: number, x: number, depth: number) {
    const a = (i * tau) / 3
    const c = Math.cos(a),
      s = Math.sin(a)
    return `${num(c * x + s * depth)} ${num(s * x - c * depth)}`
  }
  const arc = `A${r} ${r} 0 0 1 `
  let path = `M0 ${-r}`
  for (let i = 0; i < 3; i++) {
    const j = i + 1
    path += arc + point(i, shoulder, cap)
    path += `Q${point(i, w, cap - 0.5)} ${point(i, w, cap - 3)}L${point(i, w, neck)}`
    path += `Q${point(i, w, corner)} ${point(j, -w, neck)}L${point(j, -w, cap - 3)}`
    path += `Q${point(j, -w, cap - 0.5)} ${point(j, -shoulder, cap)}`
  }
  return path + arc + `0 ${-r}Z`
}
