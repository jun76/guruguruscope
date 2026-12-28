// Tiny transparent GIF fixtures. Each patch paints one pixel on row 0.
// This fixes the offset, timing and disposal independent of an encoder's
// automatic delta compression.
type Step = [x: number, color: number, delay: number, disposal: number]

export function tinyGif(width: number, steps: Step[]) {
  const header = Buffer.from('GIF89a')
  const screen = [width, 0, 1, 0, 0x81, 0, 0]
  const colors = [0, 0, 0, 255, 0, 0, 0, 255, 0, 0, 0, 255]
  const comment = [0x21, 0xfe, 2, 0x2c, 0x3b, 0]
  const frames = steps.flatMap(([x, color, delay, disposal]) => [
    0x21,
    0xf9,
    4,
    1 | (disposal << 2),
    delay,
    0,
    0,
    0,
    0x2c,
    x,
    0,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    // LZW codes for clear, one colour index, then end.
    2,
    2,
    0x44 | (color << 3),
    1,
    0,
  ])
  return Buffer.from([...header, ...screen, ...colors, ...comment, ...frames, 0x3b])
}

export const patches = tinyGif(3, [
  [0, 1, 10, 1], // keep the red pixel
  [0, 2, 20, 3], // green briefly covers red, then restore red
  [1, 3, 10, 2], // blue on the right, clear it for the last frame
  [2, 2, 40, 1],
])

export const twelve = tinyGif(
  12,
  Array.from({ length: 12 }, (_, i) => [i, 1, i % 3 === 1 ? 9 : 8, 2]),
)
export const single = tinyGif(1, [[0, 1, 0, 0]])
