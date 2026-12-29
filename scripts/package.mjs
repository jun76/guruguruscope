// Explicit source allowlist: do not include local settings, test media, or imported files.
import { readFile, readdir, mkdir, writeFile, stat } from 'node:fs/promises'
import { createServer } from 'vite'
import { zipSync, unzipSync, strToU8 } from 'fflate'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'

await mkdir('release', { recursive: true })
const digest = []
async function save(name, files) {
  const archive = 'guruguruscope-' + name + '.zip'
  const data = zipSync(files, { level: 6, mtime: new Date(2025, 0, 1) })
  const restored = unzipSync(data)
  assert.deepEqual(Object.keys(restored).sort(), Object.keys(files).sort())
  for (const [path, bytes] of Object.entries(restored)) {
    assert.equal(Buffer.compare(files[path], bytes), 0, path)
  }
  await writeFile('release/' + archive, data)
  digest.push(createHash('sha256').update(data).digest('hex') + '  ' + archive)
  console.log(archive, Object.keys(files).length + ' files', data.length + ' bytes')
}

async function addPath(path, files, name = path) {
  const info = await stat(path)
  if (info.isDirectory()) {
    for (const entry of (await readdir(path)).sort()) {
      if (entry.startsWith('.') || entry.endsWith('~') || entry.endsWith('.blend1')) continue
      await addPath(path + '/' + entry, files, (name ? name + '/' : '') + entry)
    }
  } else if (info.isFile()) {
    files[name] = await readFile(path)
  }
}
const pages = {}
await addPath('dist', pages, '')
assert.deepEqual(pages['LICENSE.txt'], await readFile('LICENSE'))
assert.deepEqual(pages['ASSET-LICENSE.md'], await readFile('ASSET-LICENSE.md'))
for (const name of [
  'index.html',
  '_headers',
  'llms.txt',
  'agent.json',
  'models/disc-12.glb',
  'models/disc-mirror.glb',
  'models/drum-12.glb',
  'audio/waltz.mp3',
  'art/logo.webp',
  'art/logo-latin.webp',
  'art/history-disc.webp',
  'art/history-drum.webp',
])
  assert.ok(pages[name], name)
await save('pages', pages)

const source = {}
for (const path of [
  '.gitignore',
  '.node-version',
  '.prettierrc.json',
  'LICENSE',
  'ASSET-LICENSE.md',
  'README.md',
  'DEVELOPMENT.md',
  'docs',
  'index.html',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'playwright.config.ts',
  'assets',
  'public',
  'src',
  'examples',
  'scripts',
  'tests/browser',
  'tests/optics.test.ts',
  'tests/print.test.ts',
]) {
  await addPath(path, source, 'guruguruscope/' + path)
}
await save('source', source)

// Generate the starter set through the actual template code. Every sample
// shares the star back, base and outer wrap for these 12-frame toys.
const vite = await createServer({
  // This one-shot template export needs neither app plugins nor file watchers.
  configFile: false,
  cacheDir: 'node_modules/.vite-package',
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
try {
  const { example, samples } = await vite.ssrLoadModule('/src/core/model.ts')
  const { translations } = await vite.ssrLoadModule('/src/i18n.ts')
  const { printSvg, defaultSheet } = await vite.ssrLoadModule('/src/core/print.ts')
  const kit = {}
  const count = 12
  for (const name of samples) {
    const frames = example(name, count)
    for (const kind of ['disc', 'back', 'drum', 'base', 'cover', 'insert']) {
      const hasPictures = ['disc', 'drum', 'insert'].includes(kind)
      if (name !== samples[0] && !hasPictures) continue
      const title = hasPictures ? kind + '-' + name : kind
      const svg = printSvg({
        kind,
        count,
        frames,
        fit: 'contain',
        sheet: defaultSheet,
        t: translations.ja,
      })
      kit[title + '-12-A4.svg'] = strToU8(svg)
    }
  }
  assert.equal(Object.keys(kit).length, 12)
  kit['ASSET-LICENSE.md'] = pages['ASSET-LICENSE.md']
  await save('A4', kit)
} finally {
  await vite.close()
}
await writeFile('release/SHA256SUMS', digest.join('\n') + '\n')
