import { dot, group, line, move, num, repeat, shape, star, tau, turn } from './shapes'
import { type Count, type Fit, type Frame, mm } from '../core/model'
import { bandPattern, insertHeight, insertTop } from '../core/drumPattern'

const ink = '#12364a',
  red = '#dc4229',
  wine = '#9a291e',
  cream = '#fff1cb'
const gold = '#ffbb38',
  teal = '#10757a',
  ochre = '#bc6927'
export const svgNamespaces =
  'xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"'
export function svgScene(width: number, height: number, body: string, resolution: number) {
  return `<svg ${svgNamespaces} width="${resolution}" height="${Math.round((resolution * height) / width)}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none">${body}</svg>`
}

function frameArt(frame: Frame | undefined, size: number, fit: Fit) {
  if (!frame) return dot(0, 0, size * 0.2, '#efdbb1') + dot(0, 0, size * 0.16, cream)
  if (frame.drawing) return group(`scale(${size / 200}) translate(-100 -100)`, frame.drawing)
  const side = num(size),
    pos = num(-size / 2)
  return `<image x="${pos}" y="${pos}" width="${side}" height="${side}" overflow="hidden" preserveAspectRatio="xMidYMid ${fit === 'cover' ? 'slice' : 'meet'}" xlink:href="${frame.uri}"/>`
}
function ring(r: number, stroke: string, width: number, dash = '') {
  return `<circle r="${r}" fill="none" stroke="${stroke}" stroke-width="${width}" ${dash ? 'stroke-dasharray="' + dash + '"' : ''}/>`
}

// Fit a whole number of dashes between successive openings.
function repeatDash(radius: number, count: Count, target: number, ratio: number) {
  const interval = (tau * radius) / (count * Math.round(target / count))
  return `${interval * ratio} ${interval * (1 - ratio)}`
}
function sunburst(count: Count) {
  const n = count <= 10 ? 2 * count : count
  const dx = num(175 * Math.sin(Math.PI / (2 * n))),
    dy = num(175 * Math.cos(Math.PI / (2 * n)))
  return (
    dot(0, 0, 223, ochre) +
    dot(0, 0, 218, ink) +
    dot(0, 0, 213, teal) +
    repeat(2 * n, i =>
      turn((i * 180) / n, 0, 0, i % 2 ? dot(0, -196, 3.6, cream) : star(0, -197, 11.5, '#ffe18a')),
    ) +
    dot(0, 0, 180, gold) +
    dot(0, 0, 175, cream) +
    repeat(n, i =>
      turn((i * 360) / n, 0, 0, shape(`M0 0L-${dx} -${dy}A175 175 0 0 1 ${dx} -${dy}Z`, red)),
    ) +
    ring(171, ochre, 2) +
    dot(0, 0, 88, wine) +
    dot(0, 0, 84, gold) +
    dot(0, 0, 80, red) +
    ring(72, cream, 3.5, repeatDash(72, count, 36, 0.32)) +
    dot(0, 0, 61, ink)
  )
}

// Both the real paper template and the moving surface use these same shapes.
// A positive phase rotates the disc clockwise. Frame i is i steps before 12 o'clock.
export function discArt(
  count: Count,
  frames: Frame[],
  fit: Fit,
  mirror = false,
  include?: (cx: number, cy: number, halfWidth: number) => boolean,
) {
  const step = 360 / count,
    c = mm.discPictureRadius * 500
  // A square image must fit even at its two inner corners. Stay between
  // the rays to the near edges of the two mouths, clear of the actual V.
  const slope = Math.tan(Math.PI / count - mm.discSlitAngle / 2)
  const square = (2 * c * slope) / (1 + slope)
  // Inset each side by 0.2 mm on A4 so the inner corners also clear the
  // printed cut line when a photo fills the square.
  const inset = (0.2 * 1000) / mm.diameter[count]
  const photo = Math.min(170, square - 2 * inset)
  const illustration = Math.min(208, square * 1.09) // Built-in drawings have transparent corners.
  const pieces = repeat(count, i => {
    const size = frames[i]?.drawing ? illustration : photo
    let visible = true
    if (include) {
      // A picture may straddle two printed quarters. Test the bounding box
      // after rotation and mirror reversal, not just its centre point.
      const angle = (-i * tau) / count
      const s = Math.sin(angle),
        cos = Math.cos(angle)
      visible = include((mirror ? -c : c) * s, -c * cos, ((Math.abs(s) + Math.abs(cos)) * size) / 2 + 1)
    }
    return turn(
      -i * step,
      0,
      0,
      (visible ? move(0, -c, frameArt(frames[i], size, fit)) : '') + star(0, -239, 7, red, 4),
    )
  })
  const disk =
    dot(0, 0, 502, ink) +
    dot(0, 0, 495, gold) +
    dot(0, 0, 489, wine) +
    dot(0, 0, 485, red) +
    repeat(count, i =>
      turn(
        i * step,
        0,
        0,
        repeat(7, j =>
          turn(
            ((j - 3) * step) / 8,
            0,
            0,
            j === 3 ? star(0, -474, 9, cream, 4) : dot(0, -474, j % 2 ? 3.4 : 4.7, '#ffdf86'),
          ),
        ),
      ),
    ) +
    dot(0, 0, 462, gold) +
    dot(0, 0, 457, teal) +
    dot(0, 0, 452, cream) +
    ring(443, '#cc9345', 1.7, repeatDash(443, count, 214, 0.54)) +
    pieces +
    sunburst(count)
  return move(500, 500, mirror ? group('scale(-1 1)', disk) : disk)
}

// Keep the gold rings and stars away from the middle of the V, where
// the eye needs a dark surround to see the reflection as each slit passes.
export function discBackArt(count: Count) {
  const step = 360 / count
  const edge = (0.5 * Math.PI) / count
  const ray = (r: number, a: number) => `${num(Math.sin(a) * r)} ${num(-Math.cos(a) * r)}`
  const spokes = repeat(count, i =>
    turn(
      i * step,
      0,
      0,
      shape(`M0 0L${ray(478, -edge)}A478 478 0 0 1 ${ray(478, edge)}Z`, '#11364b') +
        dot(0, -485, 5.4, '#ffe09b') +
        star(0, -313, 23, '#ffbf4f', 4) +
        star(0, -313, 11, '#fff0b9', 4) +
        star(0, -264, 9, '#329397', 4) +
        turn(step / 2, 0, 0, line('M-14-404L-20-469M14-404L20-469', '#c78a44', 2.5)),
    ),
  )
  return move(
    500,
    500,
    dot(0, 0, 501, ink) +
      dot(0, 0, 496, gold) +
      dot(0, 0, 490, wine) +
      dot(0, 0, 479, '#0a263c') +
      spokes +
      ring(398, '#ecad45', 4.5) +
      ring(386, '#b47537', 2.4) +
      ring(244, '#338984', 3) +
      ring(233, '#ffa947', 2.6, repeatDash(233, count, 120, 0.49)) +
      sunburst(count) +
      ring(97, '#f4b949', 3.8) +
      dot(0, 0, 83, ink) +
      dot(0, 0, 73, red) +
      dot(0, 0, 61, cream) +
      star(0, 0, 57, teal, 8) +
      dot(0, 0, 30, gold),
  )
}

export function discOutline(count: Count) {
  const p = (a: number, r: number) => `${num(500 + Math.sin(a) * r)} ${num(500 - Math.cos(a) * r)}`
  const half = mm.discSlitAngle / 2,
    full = 500,
    inner = full * (1 - mm.discSlitDepth)
  return (
    'M' +
    p(-tau / (count * 2) - half, full) +
    repeat(count, i => {
      const a = ((i - 0.5) * tau) / count
      // Both scissor cuts run directly from the outer edge to one tip.
      return `L${p(a, inner)}L${p(a + half, full)}A500 500 0 0 1 ${p(a + tau / count - half, full)}`
    }) +
    'Z'
  )
}

function stripe(y: number, h: number, w: number, c: string) {
  return `<rect y="${y}" width="${w}" height="${h}" fill="${c}"/>`
}

// Print the same row at the same pitch on the drum and on a loose refill.
// The little triangles belong only to the refill and point to the V tips.
export function drumPictures(
  count: Count,
  frames: Frame[],
  fit: Fit,
  start: number,
  length: number,
  insert = false,
) {
  const { pitch } = bandPattern(count)
  const w = length * pitch
  return (
    stripe(0, insertHeight, w, cream) +
    stripe(0, 0.75, w, gold) +
    stripe(1, 0.45, w, red) +
    stripe(insertHeight - 2, 0.6, w, red) +
    stripe(insertHeight - 1, 1, w, teal) +
    repeat(length, i =>
      move(
        pitch * (i + 0.5),
        0,
        (insert ? shape('M-1.6 1.5L0 0L1.6 1.5Z', ink) : '') +
          move(0, mm.drumPictureCenter - insertTop, frameArt(frames[i + start], 31, fit)),
      ),
    )
  )
}

export function drumArt(count: Count, frames: Frame[], fit: Fit, start = 0, length: number = count) {
  const { pitch } = bandPattern(count)
  const w = length * pitch
  return (
    stripe(0, mm.drumWall, w, cream) +
    stripe(0, insertTop, w, ink) +
    stripe(1.4, 0.55, w, gold) +
    stripe(28.7, 0.4, w, ochre) +
    move(0, insertTop, drumPictures(count, frames, fit, start, length)) +
    repeat(length, i =>
      move(
        pitch * (i + 0.5),
        0,
        dot(-pitch * 0.39, 16, 0.7, gold) +
          dot(pitch * 0.39, 16, 0.7, gold) +
          star(-pitch * 0.28, 16, 2, gold, 4) +
          star(pitch * 0.28, 16, 2, gold, 4),
      ),
    )
  )
}

export function drumCover(count: Count, length: number = count) {
  const { pitch } = bandPattern(count)
  const w = pitch * length
  return (
    stripe(0, 66, w, '#143c54') +
    stripe(0.6, 2, w, red) +
    stripe(2.6, 0.52, w, gold) +
    stripe(32, 1, w, gold) +
    stripe(33, 31, w, red) +
    stripe(34.5, 0.55, w, gold) +
    stripe(61, 0.55, w, gold) +
    stripe(63, 3, w, teal) +
    repeat(length, i =>
      move(
        i * pitch,
        0,
        move(
          pitch / 2,
          0,
          [-1, 1]
            .map(side =>
              line(
                `M${side * (mm.drumSlitWidth / 2 + 1)} 3L${side * 1.2} ${mm.drumSlitBottom}`,
                '#ce9341',
                0.52,
              ),
            )
            .join(''),
        ) +
          move(pitch * 0.21, 15, star(0, 0, 3.7, gold, 4) + dot(0, 6, 0.72, gold)) +
          move(pitch * 0.79, 15, star(0, 0, 3.7, gold, 4) + dot(0, 6, 0.72, gold)) +
          shape(`M0 35H${pitch}Q${pitch * 0.5} 58 0 35Z`, wine) +
          move(
            pitch * 0.5,
            48,
            group(
              `scale(${pitch / 40} 1)`,
              shape('M-20 0L0-13.5 20 0 0 13.5Z', gold) +
                shape('M-18 0L0-12 18 0 0 12Z', teal) +
                star(0, 0, 8.5, '#ffe086') +
                dot(-11, 0, 1, cream) +
                dot(11, 0, 1, cream),
            ),
          ),
      ),
    )
  )
}
