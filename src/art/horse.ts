import { dot, group, line, move, num, repeat, shape, star, tau, turn } from './shapes.ts'

// Key poses of a gallop. Each row is the knee/hock, fetlock and toe in body space.
// Front and rear pairs touch down at different times, so the legs pass under the trunk.
const front = [
  [148, 116, 172, 130, 183, 137],
  [141, 125, 153, 152, 161, 163],
  [121, 129, 120, 152, 126, 164],
  [106, 128, 92, 151, 93, 163],
  [107, 130, 85, 143, 78, 151],
  [124, 134, 101, 145, 93, 140],
  [142, 120, 125, 140, 114, 140],
  [150, 107, 153, 133, 152, 145],
]
const back = [
  [46, 127, 24, 137, 13, 143],
  [43, 131, 26, 145, 25, 155],
  [46, 139, 43, 149, 53, 151],
  [56, 139, 76, 145, 86, 149],
  [70, 134, 91, 148, 98, 159],
  [59, 130, 69, 153, 75, 164],
  [46, 133, 43, 154, 47, 165],
  [39, 124, 21, 149, 20, 159],
]
const ink = '#172f46',
  mane = '#091d31',
  far = '#38566a',
  red = '#ed3c25'
const gold = '#ffa918',
  light = '#ffdc68',
  cream = '#fff3cd'

function pose(keys: number[][], t: number) {
  const k = Math.floor(t * keys.length)
  const u = t * keys.length - k
  const at = (i: number) => keys[(k + i + keys.length) % keys.length]
  return keys[0].map((_, i) => {
    const a = at(-1)[i],
      b = at(0)[i],
      c = at(1)[i],
      d = at(2)[i]
    return num(b + u * 0.5 * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))))
  })
}

function limb(x: number, y: number, x2: number, y2: number, w: number, w2: number, color: string) {
  const l = num(Math.hypot(x2 - x, y2 - y)),
    a = num((Math.atan2(y2 - y, x2 - x) * 180) / Math.PI)
  return group(
    `translate(${x} ${y}) rotate(${a})`,
    shape(
      `M0 ${-w} Q${l * 0.61} ${-w2} ${l} ${-w2} A${w2} ${w2} 0 0 1 ${l} ${w2} Q${l * 0.6} ${w2} 0 ${w} A${w} ${w} 0 0 1 0 ${-w}Z`,
      color,
    ),
  )
}

function leg(t: number, rear: boolean, behind: boolean) {
  const c = behind ? far : ink
  const [x, y, u, v, X, Y] = pose(rear ? back : front, t)
  const angle = num((Math.atan2(Y - v, X - u) * 180) / Math.PI - 66)
  const thigh = rear
    ? limb(66, 101, num(x + 19), num(y - 18), 17, 9, c) + limb(num(x + 19), num(y - 18), x, y, 10, 5, c)
    : limb(120, 101, x, y, 12, 5.4, c)
  return (
    thigh +
    limb(x, y, u, v, 4.5, 3.4, c) +
    limb(u, v, X, Y, 4.2, 3.4, c) +
    group(
      `translate(${X} ${Y}) rotate(${angle})`,
      shape('M-6-8 Q-2-6 2-10 L4-4 0 0-4-1Z', behind ? '#d49e49' : gold) +
        shape('M-4-4 Q2-7 4-6 Q10-3 10 2 L-3 3Z', mane),
    )
  )
}

export function horse(t: number) {
  const a = t * tau,
    bob = 6 * Math.sin(a) - 4.5 * Math.cos(2 * a),
    wave = 8 * Math.sin(a - 0.8)
  const flutter = num(6 * Math.cos(a - 0.1))
  const tail = turn(
    wave,
    54,
    85,
    shape(
      `M58 79 Q34 ${48 + flutter} 19 ${74 + flutter} Q10 ${90 + flutter} 3 ${83 + flutter} Q9 ${102 + flutter} 28 ${93 + flutter} L21 ${101 + flutter} Q35 ${101 + flutter} 40 87 Q47 78 55 92Z`,
      mane,
    ) +
      line(
        `M47 77Q33 ${63 + flutter} 24 ${80 + flutter} Q17 ${91 + flutter} 11 ${89 + flutter}`,
        '#345981',
        2,
      ) +
      turn(wave, 49, 82, shape('M52 80L32 71 37 81 29 87 54 86Z', red)) +
      dot(51, 83, 5, gold),
  )
  const body =
    shape(
      'M52 79 C67 67 80 78 96 76 C116 75 109 49 128 45 Q141 44 152 58 C139 78 150 92 134 110 Q124 122 107 119 Q86 115 76 121 C55 130 30 103 52 79Z',
      ink,
    ) + shape('M52 84 Q65 72 74 81 Q58 78 51 94Z', '#396080')
  const crest =
    shape(
      `M145 47 C122 25 111 ${58 + flutter} 91 ${52 + flutter} Q96 ${59 + flutter} 105 59 L91 ${68 + flutter * 0.4} Q105 70 115 66 L106 78 Q124 76 129 59Z`,
      mane,
    ) + line(`M125 47Q115 ${57 + flutter} 106 55`, '#396181', 2)
  const head = turn(
    -wave * 0.6,
    133,
    62,
    shape(
      'M119 55 Q131 41 133 45 L128 30 Q138 31 142 43 L151 32 L150 46 Q158 49 160 56 L176 74 Q180 84 169 87 L151 76 Q136 80 131 66Z',
      ink,
    ) +
      shape('M159 57 L176 74 Q180 84 169 87 L158 80 165 75Z', '#fee3a5') +
      dot(172, 77, 2.1, mane) +
      line('M168 81Q170 84 174 83', mane, 1.5) +
      line('M139 48Q140 65 148 70L164 78M152 50L139 64M161 81L171 70', gold, 3.5) +
      shape('M135 46Q145 35 161 49L151 49 164 56Q145 56 135 46Z', mane) +
      dot(151, 60, 3.6, cream) +
      dot(152, 60, 2.45, mane) +
      dot(143, 66, 5.5, red) +
      dot(143, 66, 2.7, light) +
      turn(
        -wave,
        141,
        43,
        shape('M142 44 C122 38 110 15 135 18 Q144 21 141 33 Q151 20 155 28 Q159 36 142 44Z', red) +
          line('M141 41L130 24', '#ff8860', 2) +
          star(141, 44, 7, light),
      ),
  )
  const saddle =
    shape(
      'M69 74 Q87 72 109 74 L111 97 Q110 104 104 103 Q99 111 94 106 Q88 114 81 107 Q73 110 71 104 Q65 104 64 98Z',
      gold,
    ) +
    shape('M70 75L107 75L108 97 Q87 110 67 97Z', red) +
    line('M72 74Q83 80 106 73', mane, 7) +
    star(88, 91, 10, light) +
    repeat(2, i => dot(73 + i * 29, 90, 2, cream)) +
    line('M118 65Q128 81 141 83', red, 8) +
    repeat(3, i => dot(121 + i * 7, 69 + i * 5.5, 2.1, light)) +
    line('M145 67 Q126 92 106 74', gold, 2)
  return move(
    2,
    bob + 5,
    turn(
      4.5 * Math.sin(a + 0.3),
      99,
      99,
      tail +
        leg(t - 0.135, true, true) +
        leg(t + 0.13, false, true) +
        crest +
        body +
        leg(t, true, false) +
        leg(t, false, false) +
        head +
        saddle,
    ),
  )
}
