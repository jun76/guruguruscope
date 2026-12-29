// Noto Sans CJK Bold (SIL OFL 1.1). Only the paths needed on the print
// sheets are packed. The browser never has to fetch or install a font.
import { readFile, writeFile } from 'node:fs/promises'
import { Blob, Face, Font } from 'harfbuzzjs'
import { format } from 'prettier'
import { translations } from '../src/i18n.ts'
import { printKeys } from '../src/core/printStrings.ts'

const source = process.argv[2] ?? '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
const data = await readFile(source)
const blob = new Blob(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
const fonts = ['JP', 'KR', 'SC'].map((region, index) => {
  const face = new Face(blob, index)
  if (face.upem !== 1000 || !face.getName(1, 'en')?.endsWith(region)) throw new Error(source)
  return new Font(face)
})
const strings = Object.values(translations).flatMap(t => printKeys.map(k => t[k]))
const chars = new Set('GuruGuruScope Ømm 0123456789./·→' + strings.join(''))
const glyphs = {}
for (const char of [...chars].sort()) {
  const font = fonts[/\p{Script=Hangul}/u.test(char) ? 1 : /\p{Script=Han}/u.test(char) ? 2 : 0]
  const id = font.nominalGlyph(char.codePointAt(0))
  if (!id) throw new Error('Missing print glyph ' + char)
  glyphs[char] = [font.glyphHAdvance(id), font.glyphToPath(id)]
}
await writeFile(
  'src/core/print-glyphs.json',
  await format(JSON.stringify(glyphs), { parser: 'json', printWidth: 105 }),
)
console.log('Print glyphs:', chars.size)
