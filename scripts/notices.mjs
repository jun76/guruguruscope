import { readFile, writeFile } from 'node:fs/promises'
const list = ['react', 'react-dom', 'scheduler', 'lucide-react', 'three', 'fflate']
const licenses = [
  'guruguruscope — third-party notices',
  'Font licenses are in /fonts/fredoka-license.txt and /fonts/zen-maru-gothic-license.txt.',
]
for (const lib of list) {
  const root = 'node_modules/' + lib
  const { name, version } = JSON.parse(await readFile(root + '/package.json', 'utf8'))
  licenses.push(name + ' ' + version + '\n' + (await readFile(root + '/LICENSE', 'utf8')).trim())
}
await writeFile('public/third-party-notices.txt', licenses.join('\n\n') + '\n')
