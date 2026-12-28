import { dot, group, line, move, repeat, shape, star, turn } from './shapes'
import type { Mode } from '../core/model'

// Small printable assembly illustrations. The colors correspond to the real pieces.
const ink = '#17344a',
  teal = '#147777',
  red = '#d43e27',
  gold = '#ffbc35',
  pale = '#fff1c7'
const silver = '#afcbd0'
const ray = (d: string) =>
  `<path d="${d}" fill="none" stroke="${red}" stroke-width="2.6" stroke-dasharray="4 3"/>`
const arrow = (x: number, y: number, angle = 0) =>
  move(x, y, turn(angle, 0, 0, shape('M6 0L-5-6-3 0-5 6Z', red)))
const eye = move(
  154,
  35,
  shape('M-20 1Q-6-13 16-13L17 13Q-5 14-20 1Z', ink) +
    shape('M-16 1Q-2-10 13-10L14 10Q-4 9-16 1Z', 'white') +
    dot(-3, 0, 5, ink, 8) +
    dot(-4, -4, 1.6, 'white') +
    line('M-14-10Q-2-18 16-18', ink, 3),
)

function wheel(back = false) {
  return (
    dot(0, 0, 39, ink) +
    dot(0, 0, 37, back ? ink : red) +
    (back
      ? ''
      : dot(0, 0, 34, pale) +
        repeat(8, i => turn(i * 45, 0, 0, dot(0, -26, 4.4, ink) + dot(1, -28, 1.2, 'white'))) +
        dot(0, 0, 18, teal) +
        dot(0, 0, 15, pale) +
        repeat(10, i => turn(i * 36, 0, 0, shape('M0 0L-2.4-15H2.4Z', red)))) +
    repeat(8, i => turn(i * 45 + 22.5, 0, 0, line('M0-39V-29', back ? 'white' : ink, 2.6))) +
    dot(0, 0, 4.9, gold) +
    dot(0, 0, 1.7, ink)
  )
}
function scissors(x: number, y: number) {
  return move(
    x,
    y,
    turn(
      -20,
      0,
      0,
      shape('M-22-31Q-13-34 11 12L5 15Z', silver) +
        shape('M0-38Q-12-32-13 18H-7Z', '#7195a2') +
        dot(-6, -3, 3.6, ink) +
        dot(-10, 20, 9, red, 12) +
        dot(-10, 20, 4.7, 'white', 7) +
        dot(10, 14, 9, red, 12) +
        dot(10, 14, 4.7, 'white', 7),
    ),
  )
}
function band() {
  return (
    shape('M0 0H117V27H0Z', ink) +
    shape('M1 13H116V26H1Z', pale) +
    repeat(4, i => move(15 + i * 28.8, 0, line('M0 3V10', 'white', 2.8) + star(0, 19.5, 5, red)))
  )
}
function cut(mode: Mode) {
  if (mode === 'disc') return move(75, 53, wheel()) + scissors(126, 63)
  return (
    move(17, 12, band()) +
    move(17, 44, band()) +
    move(69, 81, dot(0, 0, 37, ink, 11) + dot(0, 0, 34, pale, 9) + dot(0, 0, 3, red, 1.8)) +
    scissors(137, 59)
  )
}
function spindle() {
  return (
    shape('M124 26H137L141 92H122Z', '#b56b32') +
    shape('M124 26H132L134 92H122Z', '#e49e54') +
    dot(130, 46, 4.7, ink) +
    move(82, 46, group('scale(.72 1)', wheel())) +
    ray('M14 46H152') +
    arrow(150, 46) +
    shape('M19 43L48 45 19 50Z', '#be6e18') +
    shape('M19 42L48 45 19 46Z', gold) +
    dot(17, 46, 5, '#ad6017', 9) +
    dot(15, 46, 4, gold, 7)
  )
}
function mirror() {
  // The eye, the open notch at twelve o'clock and the top picture in the
  // mirror lie on one line. Use the same left/right layout as the simulator.
  const post = (x: number) =>
    move(
      x,
      0,
      line('M0 44V93', red, 4) +
        dot(0, 92, 5, teal, 7) +
        dot(0, 96, 9, red, 3.5) +
        dot(0, 94, 8, gold, 2.2) +
        dot(0, 50, 5, gold) +
        dot(0, 50, 2.6, red),
    )
  const stand =
    post(99) +
    post(168) +
    dot(133.5, 50, 32, gold, 41) +
    dot(133.5, 50, 30.5, red, 39) +
    dot(133.5, 50, 28.5, teal, 36.5) +
    dot(133.5, 50, 26.5, '#a8dce3', 34) +
    dot(133.5, 10, 7, gold) +
    dot(133.5, 10, 5.5, teal) +
    star(133.5, 10, 4.7, gold) +
    shape('M108 40L124 18 129 17 107 51ZM138 83L159 52 158 59 142 82Z', '#e5fbff') +
    move(133.5, 50, group('scale(.52 .7)', wheel()))
  const back =
    move(
      70,
      58,
      group(
        'scale(.425 .94)',
        turn(22.5, 0, 0, wheel(true)) +
          repeat(8, i => turn(i * 45 + 22.5, 0, 0, star(0, -22, 4.4, gold, 4))),
      ),
    ) +
    line('M70 58V98', '#b17035', 5) +
    dot(70, 58, 4.6, gold) +
    dot(70, 58, 2.3, red) +
    dot(70, 97, 12, red, 4) +
    dot(70, 95, 9, gold, 2) +
    line('M70 21V30', pale, 3)
  return (
    stand +
    back +
    group('matrix(-1 0 0 1 176 -13)', eye) +
    ray('M41 22L124 31') +
    arrow(124, 31, 6) +
    line('M47 39Q32 60 46 79', red, 3) +
    arrow(47, 80, 55)
  )
}
function wall() {
  return (
    dot(0, -20, 50, ink, 15) +
    dot(0, -19, 47, pale, 13) +
    shape('M-49-22Q0-43 49-22L48-14Q0-31-48-14Z', ink) +
    repeat(5, i =>
      move((i - 2) * 18, (i - 2) ** 2 * 1.3, line('M0-31V-25', 'white', 2) + star(0, -17, 4, red)),
    ) +
    shape('M-50-20C-45 0 45 0 50-20V19C48 39-48 39-50 19Z', ink) +
    shape('M-49 1C-30 16 30 16 49 1V19C39 36-39 36-49 19Z', red) +
    repeat(5, i =>
      move((i - 2) * 19, (i - 2) ** 2 * -1.4, line('M0-3V7', 'white', 2.8) + star(0, 20, 6, gold)),
    )
  )
}
function join() {
  return (
    move(91, 43, group('scale(1 .88)', wall())) +
    line('M38 42Q8 36 22 15', red, 3) +
    arrow(23, 15, -52) +
    line('M145 42Q174 36 159 15', red, 3) +
    arrow(159, 15, -130) +
    dot(91, 89, 52, ink, 10) +
    dot(91, 89, 49, pale, 8) +
    line('M91 71V84', teal, 2.8) +
    arrow(91, 82, 90)
  )
}
function drum() {
  return (
    dot(74, 92, 29, red, 6) +
    shape('M53 91L69 84 70 64H78L79 84 96 91Z', '#cc7922') +
    dot(74, 80, 7, gold, 4) +
    move(74, 43, wall()) +
    eye +
    ray('M140 35L79 28') +
    arrow(80, 28, 185) +
    line('M34 75Q42 88 57 85', red, 3) +
    arrow(59, 85)
  )
}

export const assemblyArt = {
  disc: [cut('disc'), spindle(), mirror()],
  drum: [cut('drum'), join(), drum()],
}
export function guidePicture(body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 106">${body}</svg>`
}
