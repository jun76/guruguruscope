import glyphs from './print-glyphs.json' with { type: 'json' }
import { num } from '../art/shapes'

export const ink = '#182f3c'

export function xml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

// A saved sheet has no connection to the site's web fonts. Use the original
// 1000-unit outlines and advances, once per glyph per sheet. Keep the words
// as accessible labels, including the punctuation and the unscaled units.
export function printLabels() {
  const paths = new Map<string, string>()
  function label(
    x: number,
    y: number,
    text: string,
    size = 3.6,
    anchor: 'middle' | 'start' | 'end' = 'middle',
    color = ink,
    maxWidth = Infinity,
  ) {
    let width = 0
    let letters = ''
    let previous = ''
    for (const char of text) {
      const glyph = glyphs[char as keyof typeof glyphs]
      if (!glyph) throw new Error(`Missing print glyph: ${char}`)
      // Leave a little air between Latin units and kana in strings like "100%に".
      if (/[A-Za-z0-9%][ぁ-ヿ]|[ぁ-ヿ][A-Za-z0-9]/u.test(previous + char)) width += 115
      if (glyph[1]) {
        const id = 'letter-' + char.codePointAt(0)!.toString(16)
        paths.set(id, String(glyph[1]))
        letters += `<use x="${width}" xlink:href="#${id}"/>`
      }
      width += Number(glyph[0])
      previous = char
    }
    const scale = Math.min(size / 1000, maxWidth / width)
    const left = x - width * scale * (anchor === 'start' ? 0 : anchor === 'middle' ? 0.5 : 1)
    return `<g role="img" aria-label="${xml(text)}" fill="${color}" transform="translate(${num(left)} ${num(y)}) scale(${scale} ${-scale})">${letters}</g>`
  }
  function defs() {
    return '<defs>' + Array.from(paths, ([id, d]) => `<path id="${id}" d="${d}"/>`).join('') + '</defs>'
  }
  return { label, defs }
}
export type Label = ReturnType<typeof printLabels>['label']
