// Render the actual models with their paper textures for the two choice buttons.
import { createServer } from 'vite'
import { chromium } from '@playwright/test'
import sharp from 'sharp'

const server = await createServer({
  cacheDir: 'node_modules/.vite-icons',
  server: { host: '127.0.0.1', port: 5128, hmr: false },
})
await server.listen()
let browser
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({ viewport: { width: 512, height: 512 } })
  await page.goto(new URL('scripts/model-view.html', server.resolvedUrls.local[0]).href)
  await page.waitForFunction(() => !!window.setToy)
  for (const pose of [
    { mode: 'disc', count: 8, phase: -0.35, side: 0 },
    { mode: 'drum', count: 12, phase: 0.45, side: 0 },
  ]) {
    await page.evaluate(pose => window.setToy(pose), pose)
    const png = await page.screenshot({ omitBackground: true })
    await sharp(png)
      .trim()
      .resize({ height: 240 })
      .webp({ quality: 94 })
      .toFile('public/art/' + pose.mode + '.webp')
  }
} finally {
  await browser?.close()
  await server.close()
}
