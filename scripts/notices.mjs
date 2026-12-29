import { readFile, readdir, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
const list = [
  'react',
  'react-dom',
  'scheduler',
  'lucide-react',
  'three',
  'fflate',
  'svgpath',
  'pdf-lib',
  '@pdf-lib/standard-fonts',
  '@pdf-lib/upng',
  'pako',
  'tslib',
]
const fromPdf = createRequire(import.meta.resolve('pdf-lib'))
const licenses = [
  'guruguruscope — third-party notices',
  'Font licenses are in /fonts/fredoka-license.txt, /fonts/zen-maru-gothic-license.txt and /fonts/noto-sans-cjk-license.txt.',
]
for (const lib of list) {
  const root = lib === 'tslib' ? dirname(fromPdf.resolve('tslib')) : 'node_modules/' + lib
  const license = (await readdir(root)).find(file => /^LICENSE(\.(md|txt))?$/i.test(file))
  if (!license) throw new Error('Missing license for ' + lib)
  const { name, version } = JSON.parse(await readFile(root + '/package.json', 'utf8'))
  licenses.push(
    name +
      ' ' +
      version +
      '\n' +
      (await readFile(root + '/' + license, 'utf8')).trim().replaceAll('\r\n', '\n'),
  )
}
await writeFile('public/third-party-notices.txt', licenses.join('\n\n') + '\n')
