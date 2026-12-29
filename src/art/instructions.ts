import { dot, group, line, move, repeat, shape, star, turn } from './shapes'
import { mm, type Mode } from '../core/model'
import { armAngles, baseOutline } from '../core/drumPattern'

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

const tip = 39 * (1 - mm.discSlitDepth)
function wheel(back = false) {
  return (
    dot(0, 0, 39, ink) +
    dot(0, 0, 37, back ? ink : red) +
    (back
      ? dot(0, 0, 36, gold) +
        dot(0, 0, 34.5, ink) +
        repeat(8, i => turn(i * 45, 0, 0, star(0, -23, 4.8, gold, 4))) +
        dot(0, 0, 15, teal) +
        dot(0, 0, 12, pale) +
        repeat(8, i => turn(i * 45, 0, 0, shape('M0 0L-2.4-12H2.4Z', red)))
      : dot(0, 0, 34, pale) +
        repeat(8, i => turn(i * 45, 0, 0, dot(0, -26, 4.4, ink) + dot(1, -28, 1.2, 'white'))) +
        dot(0, 0, 18, teal) +
        dot(0, 0, 15, pale) +
        repeat(10, i => turn(i * 36, 0, 0, shape('M0 0L-2.4-15H2.4Z', red)))) +
    repeat(8, i =>
      turn(i * 45 + 22.5, 0, 0, shape(`M-2.6-40L0 -${tip} 2.6-40Z`, 'white') + dot(0, -tip, 1.6, red)),
    ) +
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
function band(row: number) {
  return (
    shape('M0 0H119V23H0Z', ink) +
    shape('M1 11H112V22H1Z', pale) +
    shape('M112 0H119V23H112Z', gold) +
    repeat(4, i => move(14 + i * 28, 0, shape('M-3 0L0 10 3 0Z', 'white') + star(0, 16.5, 5, red))) +
    (row ? [56] : [19, 93])
      .map(x => move(x, 23, shape('M-10 0H10L7 7H-7Z', gold) + ray('M-10 0H10')))
      .join('')
  )
}
function baseIcon() {
  return (
    `<path d="${baseOutline(8)}" fill="${pale}" stroke="${ink}" stroke-width="3"/>` +
    armAngles
      .map(a =>
        turn(
          a,
          0,
          0,
          shape('M-9-39Q0-42 9-39L7-32H-7Z', gold) +
            dot(0, -25, 4.5, '#006d96') +
            dot(0, -25, 1.7, 'white'),
        ),
      )
      .join('') +
    dot(0, 0, 10, teal) +
    dot(0, 0, 7, gold) +
    line('M-4 0H4M0-4V4', ink, 2.6)
  )
}
function cut(mode: Mode) {
  if (mode === 'disc') return move(53, 47, wheel(true)) + move(88, 55, wheel()) + scissors(139, 63)
  return (
    move(13, 4, band(0)) +
    move(13, 39, band(1)) +
    move(69, 87, group('scale(1.02 .38)', baseIcon())) +
    scissors(145, 56)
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
    move(70, 58, group('scale(.425 .94)', turn(22.5, 0, 0, wheel(true)))) +
    line('M70 58V98', '#b17035', 5) +
    dot(70, 58, 4.6, gold) +
    dot(70, 58, 2.3, red) +
    dot(70, 97, 12, red, 4) +
    dot(70, 95, 9, gold, 2) +
    shape(`M68.8 20H71.2L70 ${58 - 0.94 * tip}Z`, pale)
  return (
    stand +
    back +
    group('matrix(-1 0 0 1 176 -13)', eye) +
    ray('M41 26L129 31') +
    arrow(129, 31, 3) +
    line('M47 39Q32 60 46 79', red, 3) +
    arrow(47, 80, 55)
  )
}
function wall(inside = '') {
  const rim = (side: number) => {
    const y = (x: number) => -20 + side * 14 * (1 - (x / 50) ** 2)
    return (
      'M-50-20' +
      repeat(5, i => {
        const x = (i - 2) * 19
        return `L${x - 3.5} ${y(x - 3.5)}L${x} ${y(x) + 14}L${x + 3.5} ${y(x + 3.5)}`
      }) +
      'L50-20'
    )
  }
  return (
    shape(rim(-1) + 'V12H-50Z', ink) +
    shape('M-49-4Q0-32 49-4V17H-49Z', pale) +
    repeat(5, i => move((i - 2) * 18, (i - 2) ** 2 * 1.6, star(0, -12, 4.4, red))) +
    inside +
    shape(rim(1) + 'V19C48 39-48 39-50 19Z', ink) +
    shape('M-49 -2Q0 24 49-2V19C39 36-39 36-49 19Z', red) +
    repeat(5, i => move((i - 2) * 19, (i - 2) ** 2 * -1.5, star(0, 20, 6, gold)))
  )
}
function join() {
  return (
    move(91, 40, group('scale(1 .92)', wall())) +
    line('M38 42Q8 36 22 15', red, 3) +
    arrow(23, 15, -52) +
    line('M145 42Q174 36 159 15', red, 3) +
    arrow(159, 15, -130) +
    repeat(3, i =>
      move(
        91 + (i - 1) * 40,
        69 - (i - 1) ** 2 * 6,
        shape('M-10 0H10L7 14H-7Z', gold) + ray('M-10 0H10'),
      ),
    ) +
    line('M64 86Q86 103 104 85', teal, 3) +
    arrow(104, 85, -55)
  )
}
function glueBase() {
  const bottle =
    shape('M-12-18H12V6L5 12H-5L-12 6Z', ink) +
    shape('M-10-16H10V5L4 10H-4L-10 5Z', pale) +
    shape('M-7 9H7L1 23H-1Z', red) +
    shape('M-10-12H10V2H-10Z', teal) +
    star(0, -5, 6, 'white', 4) +
    dot(0, 29, 3, teal, 4)
  return (
    move(77, 83, group('scale(1.38 .46) rotate(180)', baseIcon())) +
    move(77, 28, group('scale(1.12 .7)', wall())) +
    repeat(3, i => {
      const x = 77 + (i - 1) * 45
      const y = i === 1 ? 51 : 45
      const end = i === 1 ? 92 : 68
      return (
        move(x, y, shape('M-10 0H10L7 6H-7Z', gold)) +
        line(`M${x} ${y + 8}V${end}`, teal, 3) +
        arrow(x, end, 90)
      )
    }) +
    move(151, 55, turn(31, 0, 0, bottle))
  )
}
function hangingDrum() {
  const strings =
    line('M-39 13L0-73 39 13M0-73V23', 'white', 4) +
    line('M-39 13L0-73 39 13M0-73V23M0-73V-84', '#006d96', 2.5) +
    dot(0, -73, 4.8, teal)
  return (
    move(74, 70, group('scale(1 .8)', wall(strings))) +
    move(0, 24, eye) +
    ray('M140 59L84 57') +
    arrow(84, 57, 185) +
    line('M18 81Q8 94 40 97', red, 3) +
    arrow(40, 97, 10)
  )
}

function tapeBack() {
  const piece = shape('M0 0H70V32H0Z', ink) + shape('M2 2H68V30H2Z', pale)
  return (
    move(19, 45, piece + move(70, 0, piece)) +
    shape(
      'M63 49L69 46 76 49 83 46 90 49 97 46 104 49 111 46 116 49V74L110 71 103 74 96 71 89 74 82 71 75 74 68 71 63 74Z',
      silver,
    ) +
    line('M89 46V76', teal, 1.5) +
    move(
      84,
      23,
      dot(0, 0, 18, ink) +
        dot(1, 0, 16, teal) +
        dot(1, 0, 10, pale) +
        dot(1, 0, 7, 'white') +
        shape('M2 11Q28 21 42 8L45 16Q28 27 1 18Z', teal),
    ) +
    line('M37 89H73M142 89H105', red, 3) +
    arrow(73, 89) +
    arrow(105, 89, 180)
  )
}
function tuckInside() {
  const curl =
    shape('M-44 0C-44-20 44-20 44 0V21C45 40-44 40-44 21Z', teal) +
    shape('M-41 0C-41-16 41-16 41 0V20C28 6-28 6-41 20Z', pale) +
    repeat(5, i => star((i - 2) * 16, -2 + (i - 2) ** 2 * 1.3, 5.7, red)) +
    shape('M-44 0Q-35 12-4 13V33Q-38 31-44 21ZM44 0Q36 10 6 12V33Q38 31 44 21Z', gold)
  return (
    move(89, 76, group('scale(1.15 .77)', wall())) +
    move(89, 18, curl) +
    line('M25 18V54M153 18V54', red, 3.5) +
    arrow(25, 54, 90) +
    arrow(153, 54, 90)
  )
}
function matchTips() {
  return (
    shape('M14 8H28L40 51 52 8H78L90 51 102 8H128L140 51 152 8H166V99H14Z', ink) +
    shape('M16 55H164V97H16Z', pale) +
    shape('M16 55H164V59H16ZM16 93H164V97H16Z', gold) +
    repeat(3, i => move(40 + 50 * i, 0, shape('M-6 62L0 55 6 62Z', ink) + star(0, 77, 14, red))) +
    line('M90 10V32', red, 3.5) +
    arrow(90, 32, 90)
  )
}

export const assemblyArt = {
  disc: [cut('disc'), spindle(), mirror()],
  drum: [cut('drum'), join(), glueBase(), hangingDrum()],
  insert: [tapeBack(), tuckInside(), matchTips()],
}
export function guidePicture(body: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 106">${body}</svg>`
}
