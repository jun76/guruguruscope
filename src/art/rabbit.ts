import { dot, group, line, move, num, shape, star, tau, turn } from './shapes.ts'
const ink = '#172e49',
  gold = '#ffb323',
  red = '#e73929',
  white = '#fffef7',
  pink = '#ff9a90',
  blue = '#24718a'
const outline = (d: string, fill = white) =>
  `<path fill="${fill}" stroke="${ink}" stroke-width="3.4" stroke-linejoin="round" d="${d}"/>`
function ear(angle: number, x: number) {
  return turn(
    angle,
    x,
    0,
    move(x, 0, outline('M-6 4C-36-56 21-80 6 4Z') + shape('M-2-3Q-17-46-3-45Q7-46-2-3Z', pink)),
  )
}

export function rabbit(t: number) {
  const a = tau * t
  // Launch, hang in the air, then sink back into the top hat.
  const f = Math.min(1, (1 - Math.cos(a)) * 0.63)
  const rise = num(74 + 102 * f)
  const wiggle = Math.sin(a * 2)
  const ears = ear(-22 + wiggle * 14, -15) + ear(17 - wiggle * 17, 15)
  const face =
    outline('M-32 2C-31-37 31-37 32 2 C47 33 -45 34 -32 2Z') +
    dot(-23, 8, 6, pink, 3.4) +
    dot(23, 8, 6, pink, 3.4) +
    (t > 0.94 || t < 0.04
      ? line('M-19 0Q-14-6-10 0M10 0Q15-6 19 0', ink, 3)
      : dot(-14, -2, 3.5, ink, 5) +
        dot(14, -2, 3.5, ink, 5) +
        dot(13, -4, 1.2, white) +
        dot(-15, -4, 1.2, white)) +
    dot(0, 4, 4, red, 2.8) +
    line('M-6 9Q-3 13 0 8Q3 13 6 9M0 5V8', ink, 2) +
    line('M-27 5L-43 2M-27 9L-41 13M27 5L43 2M27 9L41 13', ink, 1.4)
  const body = outline('M-18 11Q-33 38-22 74L22 74Q33 38 18 11Z')
  const bow = shape('M0 28Q-25 5-22 29Q-20 47 0 32Q23 46 22 27Q25 8 0 28Z', red) + dot(0, 29, 5.5, gold)
  const arms =
    turn(wiggle * 23, -17, 39, outline('M-18 34Q-37 33-43 22Q-52 14-56 23Q-59 31-50 39Q-40 49-22 50')) +
    turn(
      -wiggle * 23,
      17,
      39,
      line('M40 44L59 0', ink, 6) +
        line('M55 9L59 0', gold, 6) +
        star(59, 0, 13, gold) +
        outline('M18 34Q30 38 40 28Q50 19 54 31Q55 45 22 50'),
    )
  const bunny = move(100, rise, body + arms + turn(8 * wiggle, 0, 11, ears + face) + bow)
  const under = dot(100, 125, 63, ink, 16) + dot(100, 123, 53, '#0a1d32', 10)
  const cover =
    shape('M49 129Q96 137 151 129L141 181Q97 195 59 181Z', ink) +
    shape('M59 130L66 177 79 180 74 129Z', blue) +
    shape('M51 139Q99 152 149 139L146 156Q100 170 54 156Z', red) +
    shape('M61 141L64 158 77 160 75 144Z', '#ff7355') +
    star(100, 154, 14, gold) +
    shape('M37 123Q97 143 163 123L163 130Q99 153 37 130Z', blue) +
    line('M39 130Q98 151 161 130', gold, 3)
  const dust = move(
    0,
    Math.sin(a) * 9,
    star(23, 76, 12 + wiggle * 5, gold, 4) +
      star(162, 24, 10 - wiggle * 5, red, 4) +
      star(49, 44, 6, blue, 4) +
      star(177, 97, 8, gold, 4) +
      dot(21, 99, 3, blue),
  )
  return (
    dust + under + group('', `<svg width="180" height="130" overflow="hidden">${bunny}</svg>`) + cover
  )
}
