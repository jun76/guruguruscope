// A browser agent can use the same native controls that a person uses.
// Run from this project: npm run agent -- http://127.0.0.1:5173/
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const count = 12
const destination = 'release/agent-example'
const url = new URL(process.argv[2] ?? 'http://127.0.0.1:5173/')
url.search = new URLSearchParams({ lang: 'ja', mode: 'disc', frames: String(count), source: 'images' })
await mkdir(destination, { recursive: true })

// A spinning, bouncing circus ball. The last pose leads back to the first.
function draw(t) {
  const height = 4 * t * (1 - t)
  const squash = 1 - 0.24 * Math.max(0, 1 - height / 0.34) ** 2
  const y = 171 - 36 * squash - 89 * height
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
    <ellipse cx="100" cy="172" rx="${48 - 22 * height}" ry="6" fill="#603412" opacity="${0.28 - 0.16 * height}"/>
    <g transform="translate(100 ${y}) scale(${1 / Math.sqrt(squash)} ${squash})">
      <circle r="36" fill="#ffecb2" stroke="#1a3240" stroke-width="3"/>
      <g transform="rotate(${360 * t})">
        <path fill="#df3f26" d="M0 0L-18 -30A35 35 0 0 1 18 -30Z M0 0L-18 30A35 35 0 0 0 18 30Z"/>
        <path fill="#007b79" d="M0 0L-30 -18A35 35 0 0 0 -30 18Z M0 0L30 -18A35 35 0 0 1 30 18Z"/>
        <circle r="8" fill="#ffc134" stroke="#a43b24" stroke-width="2"/>
      </g>
      <ellipse cx="-14" cy="-19" rx="7" ry="4" fill="white" opacity=".8"/>
    </g>
  </svg>`
}
const frames = await Promise.all(
  Array.from({ length: count }, async (_, i) => {
    const path = join(destination, String(i + 1).padStart(2, '0') + '.svg')
    await writeFile(path, draw(i / count))
    return path
  }),
)

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ acceptDownloads: true })
  await page.goto(url.href)
  const map = await (await page.request.get(new URL('/agent.json', url).href)).json()
  await page.click(map.welcome.silent)
  await page.setInputFiles(map.input.images.selector, frames)
  await page.waitForSelector(`${map.ready}, ${map.errors}`)
  if (await page.locator(map.errors).count())
    throw new Error(await page.locator(map.errors).first().innerText())
  const state = page.locator(map.controls.state)
  assert.equal(await page.locator(map.controls.film).count(), count)
  await page.click(map.controls.play)
  await page.waitForSelector('#simulator[data-playing="true"]:not([data-frame="1"])')
  await page.click(map.controls.play)
  await page.click('#frame-1')
  await page.click(map.controls.step)
  assert.equal(await state.getAttribute('data-frame'), '2')

  await page.click(map.controls.angle)
  await page.waitForSelector(map.controls.cameraReady)
  assert.equal(await state.getAttribute('data-mirror'), 'true')
  await page.locator('.stage').screenshot({ path: join(destination, 'mirror.png') })

  async function save() {
    await page.waitForSelector(map.output.printReady)
    const event = page.waitForEvent('download')
    await page.click(map.output.svg)
    const download = await event
    const path = join(destination, download.suggestedFilename())
    await download.saveAs(path)
    console.log(path)
  }
  await page.click(map.output.open)
  for (const button of map.output.parts.disc) {
    await page.click(button)
    await save()
  }
  await page.keyboard.press('Escape')
  await page.click('#mode-drum')
  await page.waitForSelector(map.ready)
  await page.click(map.output.open)
  for (const button of map.output.parts.drum) {
    await page.click(button)
    await save()
  }
} finally {
  await browser.close()
}
