import { dot, group, line, move, num, repeat, shape, star, tau, turn } from './shapes'
import { type Count, type Fit, type Frame, mm } from '../core/model'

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
export function discArt(count: Count, frames: Frame[], fit: Fit, mirror = false) {
  const step = 360 / count,
    c = mm.discPictureRadius * 500
  const maxSquare = (2 * c * Math.tan(Math.PI / count)) / (1 + Math.tan(Math.PI / count))
  const size = Math.min(202, maxSquare * 0.94)
  const pieces = repeat(count, i =>
    turn(
      -i * step,
      0,
      0,
      move(0, -c, frameArt(frames[i], frames[i]?.drawing ? size * 1.09 : Math.min(170, size), fit)) +
        turn(
          step / 2,
          0,
          0,
          star(0, -273, 13, red, 4) +
            dot(0, -299, 3.7, ochre) +
            dot(0, -246, 3.6, ochre) +
            line('M0-322V-380', '#ce9f56', 2.1),
        ),
    ),
  )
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
      return `L${p(a - half, inner)}L${p(a + half, inner)}L${p(a + half, full)}A500 500 0 0 1 ${p(a + tau / count - half, full)}`
    }) +
    'Z'
  )
}

function stripe(y: number, h: number, w: number, c: string) {
  return `<rect y="${y}" width="${w}" height="${h}" fill="${c}"/>`
}

export function drumArt(count: Count, frames: Frame[], fit: Fit, start = 0, length: number = count) {
  const pitch = (Math.PI * mm.diameter[count]) / count
  const w = length * pitch
  return (
    stripe(0, 66, w, cream) +
    stripe(0, 31, w, ink) +
    stripe(1.4, 0.55, w, gold) +
    stripe(28.7, 0.4, w, ochre) +
    stripe(31, 0.75, w, gold) +
    stripe(32, 0.45, w, red) +
    stripe(64, 0.6, w, red) +
    stripe(65, 1, w, teal) +
    repeat(length, i =>
      move(
        pitch * (i + 0.5),
        0,
        dot(-pitch * 0.39, 16, 0.7, gold) +
          dot(pitch * 0.39, 16, 0.7, gold) +
          star(-pitch * 0.28, 16, 2, gold, 4) +
          star(pitch * 0.28, 16, 2, gold, 4) +
          move(0, mm.drumPictureCenter, frameArt(frames[i + start], 31, fit)),
      ),
    )
  )
}

export function drumCover(count: Count, length: number = count) {
  const pitch = (Math.PI * mm.diameter[count]) / count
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
        line(`M${pitch * 0.5 - 2} 4V30M${pitch * 0.5 + 2} 4V30`, '#ce9341', 0.52) +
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
