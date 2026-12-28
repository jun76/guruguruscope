// Small, self-contained SVG pieces. Coordinates are in the artist's 200 × 200 frame.
export const tau = Math.PI * 2
export const num = (n: number) => Math.round(n * 1000) / 1000
export const repeat = (n: number, draw: (i: number) => string) =>
  Array.from({ length: n }, (_, i) => draw(i)).join('')
export const shape = (d: string, color: string) => `<path fill="${color}" d="${d}"/>`
export const line = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`
export const dot = (x: number, y: number, r: number, color: string, ry = r) =>
  `<ellipse cx="${num(x)}" cy="${num(y)}" rx="${num(r)}" ry="${num(ry)}" fill="${color}"/>`
export const group = (transform: string, children: string) =>
  `<g transform="${transform}">${children}</g>`
export const move = (x: number, y: number, children: string) =>
  group(`translate(${num(x)} ${num(y)})`, children)
export const turn = (a: number, x: number, y: number, children: string) =>
  group(`rotate(${num(a)} ${x} ${y})`, children)
export const star = (x: number, y: number, r: number, color: string, n = 5) =>
  shape(
    'M' +
      repeat(n * 2, i => {
        const a = (Math.PI * i) / n
        const d = i % 2 ? r * (n === 4 ? 0.31 : 0.46) : r
        return `${num(x + d * Math.sin(a))} ${num(y - d * Math.cos(a))} `
      }) +
      'Z',
    color,
  )
export const picture = (body: string, size = 200) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 200 200">${body}</svg>`
export const svgUrl = (source: string) =>
  'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(source)
