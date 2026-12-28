import subsetFont from 'subset-font'
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises'

const alphabet = (await readFile('src/i18n.ts', 'utf8')) + '　！〜（）「」・…↔、。'
await mkdir('public/fonts', { recursive: true })
for (const weight of [700, 900]) {
  const font = await readFile(
    `node_modules/@fontsource/zen-maru-gothic/files/zen-maru-gothic-japanese-${weight}-normal.woff2`,
  )
  const buffer = await subsetFont(font, alphabet, { targetFormat: 'woff2' })
  await writeFile(`public/fonts/maru-${weight}.woff2`, buffer)
}
for (const font of ['zen-maru-gothic', 'fredoka'])
  await copyFile(`node_modules/@fontsource/${font}/LICENSE`, `public/fonts/${font}-license.txt`)
