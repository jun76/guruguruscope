import { dot, line, move, num, repeat, shape, star, tau, turn } from './shapes.ts'

const ink = '#102f46',
  coat = '#18768b',
  bright = '#329eaa',
  red = '#ec412b',
  gold = '#ffb427',
  iv = '#fff6d7'

function ball(t: number) {
  const x = 113 - 39 * Math.cos(t * tau),
    y = 68 - 40 * Math.abs(Math.sin(t * tau))
  return move(
    x,
    y,
    turn(
      360 * t,
      0,
      0,
      dot(0, 0, 25, red) +
        shape('M-23-10Q1-22 23-10Q27-3 24 6Q-2-10-24 6Q-27-3-23-10Z', iv) +
        shape('M-24 6Q-2-10 24 6Q21 15 13 21Q1 8-13 21Q-21 16-24 6Z', gold) +
        shape('M-7-24Q-17-1-7 24L3 25Q-7 0 3-25Z', coat) +
        dot(-3, -5, 8, iv) +
        dot(-3, -5, 5, red),
    ) + dot(-9, -14, 4, '#ffffff'),
  )
}

export function seal(t: number) {
  const a = tau * t,
    sway = Math.cos(a)
  const headX = num(113 - 33 * sway),
    headY = num(114 - 4 * Math.abs(Math.sin(a)))
  const lift = Math.sin(a * 2)
  const tail = turn(
    11 * lift,
    61,
    158,
    shape('M65 155Q47 157 39 140C10 112 3 139 30 148C1 148 2 171 37 161Q56 166 70 171Z', coat) +
      line('M21 135Q27 144 44 151M18 156Q32 153 40 154', bright, 3),
  )
  // Both flippers turn about the same point inside the swaying chest.
  const flipper = (angle: number, drawing: string) =>
    move(98 - 4 * sway, 155 - 3 * sway, turn(angle, 0, 0, drawing))
  const back = flipper(-10 * sway, shape('M9 4Q38 22 65 9Q80-4 53-1Q32 1 15-5C5-9-4 1 9 4Z', ink))
  const body =
    shape(
      `M42 153Q${headX - 16} 158 ${headX - 20} ${headY} L${headX + 18} ${headY}Q${146 - 10 * sway} 172 98 177Q67 181 42 160Z`,
      coat,
    ) +
    shape(
      `M${headX - 4} ${headY + 14}L${headX + 17} ${headY} Q${148 - 10 * sway} 167 98 177 Q${headX - 3} 162 ${headX - 4} ${headY + 14}Z`,
      bright,
    ) +
    line(`M65 162Q${headX - 23} 157 ${headX - 19} 143`, bright, 3)
  const fin = flipper(
    9 * lift,
    shape('M-9 0Q-29 39 17 32Q30 28 19 22Q6 17 9 0C10-10-5-10-9 0Z', ink) +
      line('M-8 15Q-7 27 11 27', coat, 3),
  )
  const face = move(
    headX,
    headY,
    turn(
      -sway * 8,
      0,
      12,
      shape(
        'M-25 10Q-11 16 0 11Q22 16 24 8L30 21Q24 27 16 22Q13 30 2 26Q-10 32-15 24Q-25 27-31 21Z',
        red,
      ) +
        line('M-25 18Q-5 28 25 17', gold, 3) +
        star(1, 24, 8, gold) +
        dot(0, 0, 25, coat, 21) +
        dot(-11, -7, 2.9, ink, 4) +
        dot(12, -7, 2.9, ink, 4) +
        dot(-12, -9, 1, iv) +
        dot(11, -9, 1, iv) +
        dot(-17, 2, 4.2, '#ef865a', 2.4) +
        dot(18, 2, 4.2, '#ef865a', 2.4) +
        dot(0, 3, 7, ink, 8) +
        dot(0, 7, 4, red, 3) +
        dot(0, -5, 10, iv, 12) +
        dot(-6, -2, 7.6, iv) +
        dot(6, -2, 7.6, iv) +
        dot(0, -17, 7.2, ink, 5.8) +
        dot(-2, -19, 2, iv, 1) +
        repeat(2, i => {
          const dx = 2 * i - 1
          return repeat(3, j =>
            line(`M${7 * dx} ${j * 2 - 4} L${(27 - j) * dx} ${j * 6 - 6}`, ink, 1.25),
          )
        }),
    ),
  )
  return back + tail + body + fin + face + ball(t)
}
