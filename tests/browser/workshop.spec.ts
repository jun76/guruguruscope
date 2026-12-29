import { mirrorPose, project, reflect } from '../../src/art/mirrorPose'
import { discCenter, drumCenter, eyeCamera } from '../../src/art/optics'
import sharp from 'sharp'
import { expect, test, type Page } from '@playwright/test'
import { unzipSync, strFromU8 } from 'fflate'
import AxeBuilder from '@axe-core/playwright'
import { readFile } from 'node:fs/promises'
import { translations } from '../../src/i18n'
import { patches, single, twelve } from './gif'

const fixture = (n: number) => `tests/data/${n}${['.jpg', '.svg', '.png'][n % 3]}`
const eight = Array.from({ length: 8 }, (_, i) => fixture(8 - i))
const pageErrors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const errors: string[] = []
  pageErrors.set(page, errors)
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', request => {
    if (request.method() !== 'GET' && request.method() !== 'HEAD')
      errors.push('Unexpected upload: ' + request.method())
    if (
      /^https?:/.test(request.url()) &&
      !['localhost', '127.0.0.1'].includes(new URL(request.url()).hostname)
    )
      errors.push('Unexpected request: ' + request.url())
  })
})
test.afterEach(async ({ page }) => expect(pageErrors.get(page)).toEqual([]))

async function visit(page: Page, url: string) {
  await page.goto(url)
  await page.click('#sound-off')
}

async function expectArt(page: Page) {
  await expect(page.locator('.workshop')).toHaveAttribute('data-ready', 'true')
  await expect(page.locator('.theater')).toHaveAttribute('aria-busy', 'false')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(page.locator('#open-print')).toBeEnabled()
}
async function readSvg(page: Page) {
  await expect(page.locator('#print-now')).toBeEnabled()
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#download-svg')])
  expect(download.suggestedFilename()).toMatch(/\.svg$/)
  const source = await readFile(await download.path(), 'utf8')
  expect(source).toContain('<svg')
  const markup = source.replace(/data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+/g, 'embedded')
  expect(markup).not.toMatch(/NaN|undefined|<script|blob:|file:|foreignObject/)
  expect(
    await page.evaluate(svg => {
      const xml = new DOMParser().parseFromString(svg, 'image/svg+xml')
      return (
        !xml.querySelector('parsererror') &&
        [...xml.querySelectorAll('image')].every(img =>
          /^data:image\/(png|jpeg);base64,/.test(img.getAttribute('xlink:href') || ''),
        )
      )
    }, source),
  ).toBe(true)
  return source
}

test('three looping examples, all frame counts, two models and transport controls', async ({
  page,
  browserName,
}) => {
  await visit(page, '/')
  await expectArt(page)
  if (browserName === 'chromium')
    await expect(page.locator('[data-layer=model]')).toHaveCSS('visibility', 'visible')
  await expect(page.locator('#play')).toHaveText('まわす')
  await expect(page.locator('.stage-actions button')).toHaveCount(2)
  for (const n of [8, 10, 12, 16]) {
    await page.click('#count-' + n)
    await expect(page.locator('.cell')).toHaveCount(n)
    await expect(page.locator('#count-' + n)).toHaveAttribute('aria-pressed', 'true')
    await expectArt(page)
  }
  const sim = page.locator('#simulator')
  await page.click('#mode-drum')
  await expect(page.locator('.workshop')).toHaveAttribute('data-mode', 'drum')
  for (const name of ['seal', 'rabbit', 'horse']) {
    await page.click('#sample-' + name)
    await expectArt(page)
    await expect(sim).toHaveAttribute('data-playing', 'true')
    await expect(sim).not.toHaveAttribute('data-frame', '1')
    await page.click('#play')
    await expect(sim).toHaveAttribute('data-playing', 'false')
    await expect(page.locator('#frame-1')).toHaveAttribute('title', name + '-01')
  }
  await page.click('#frame-1')
  await page.click('#previous')
  await expect(sim).toHaveAttribute('data-frame', '16')
  await page.click('#next')
  await expect(sim).toHaveAttribute('data-frame', '1')
  await page.focus('#speed')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#speed')).toHaveValue('1.25')
  await expect(page.locator('#speed')).toHaveAttribute('aria-valuetext', '1.3×')
  await expect(page.locator('output[for="speed"]')).toHaveText('1.3×')
  await page.keyboard.press('End')
  await expect(page.locator('#speed')).toHaveValue('2')
  await page.click('#reverse')
  await expect(page.locator('#reverse')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.stage-actions button')).toHaveCount(2)
  await page.click('#play')
  await expect(sim).toHaveAttribute('data-playing', 'true')
  await page.click('#play')
  await expect(sim).toHaveAttribute('data-view', 'spin')
  await page.click('#view-angle')
  await expect(page.locator('#view-angle')).toHaveAttribute('aria-pressed', 'true')
  await page.click('#expand')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.click('#peek')
  await expect(page.locator('#peek')).toHaveAttribute('aria-pressed', 'true')
  await expect(sim).toHaveAttribute('data-playing', 'true')
  await page.click('#peek')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.click('#play')
  await page.click('#mode-disc')
  await expectArt(page)
})

test('changing frame count keeps the turn, playback and viewing controls on both toys', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await visit(page, '/?mode=disc&frames=12')
  await expectArt(page)
  const sim = page.locator('#simulator')
  await page.evaluate(() => {
    document.getElementById('sample-seal')!.click()
    document.getElementById('count-16')!.click()
  })
  await expect(sim).toHaveAttribute('data-count', '16')
  await expect(sim).toHaveAttribute('data-playing', 'true')
  await page.click('#count-8')
  await expectArt(page)
  await expect(sim).toHaveAttribute('data-playing', 'true')
  await page.clock.runFor(100)
  await expect(sim).toHaveAttribute('data-frame', '2')
  await page.click('#play')
  await page.click('#count-12')
  await expect(sim).toHaveAttribute('data-playing', 'false')

  // The halfway point of a turn is frame 7 of 12 (one-based), or 9 of 16.
  await page.click('#mode-drum')
  await page.click('#frame-7')
  await page.locator('#speed').press('End')
  await page.click('#reverse')
  await page.click('#peek')
  await page.click('#peek-slow')
  for (const count of [16, 8, 10]) {
    await page.click('#count-' + count)
    await expectArt(page)
    await expect(sim).toHaveAttribute('data-playing', 'true')
    await expect(sim).toHaveAttribute('data-frame', String(1 + count / 2))
    await expect(sim).toHaveAttribute('data-optics', 'slow')
  }
  await expect(page.locator('#reverse')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#speed')).toHaveValue('2')
  await page.clock.runFor(350)
  await expect(sim).toHaveAttribute('data-frame', '5')
})

test('changing frame count during a picture loop keeps the originals spinning until they match', async ({
  page,
}) => {
  await visit(page, '/?source=images&frames=12')
  await page.setInputFiles(
    '#image-files',
    Array.from({ length: 12 }, (_, i) => fixture(i + 1)),
  )
  await expectArt(page)
  await page.click('#show-animation')
  const sim = page.locator('#simulator')
  for (const count of [8, 16, 12]) {
    await page.click('#count-' + count)
    await expect(page.locator('.film img')).toHaveCount(12)
    await expect(page.locator('#frame-12')).toHaveAttribute('title', '12.jpg')
    await expect(sim).toHaveAttribute('data-count', '12')
    await expect(page.locator('.counter')).toHaveText(/\/12$/)
    await expect(sim).toHaveAttribute('data-playing', 'true')
    const frame = await sim.getAttribute('data-frame')
    await expect(sim).not.toHaveAttribute('data-frame', frame!)
    if (count !== 12) {
      await expect(page.locator('#open-print')).toBeDisabled()
      await expect(page.locator('.extra-note')).toHaveText('いまは 12コマで みているよ。')
    }
  }
  await expectArt(page)
})

test('real file input, sort, append, replace, undo, order and fully embedded images', async ({
  page,
}) => {
  await visit(page, '/?frames=8&source=images&mode=disc')
  await expect(page.locator('#play')).toBeDisabled()
  await page.setInputFiles('#image-files', eight.slice(-4))
  await expect(page.locator('.film img')).toHaveCount(4)
  await expect(page.locator('#open-print')).toBeDisabled()
  await page.setInputFiles('#image-files', eight.slice(0, 4))
  await expectArt(page)
  for (let i = 1; i <= 8; i++)
    await expect(page.locator('#frame-' + i)).toHaveAttribute('title', fixture(i).split('/').pop()!)
  await page.focus('#frame-1')
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#frame-2')).toBeFocused()
  await page.click('#reorder')
  await page.click('#move-left')
  await expect(page.locator('#frame-1')).toHaveAttribute('title', '2.png')
  const chooser = page.waitForEvent('filechooser')
  await page.click('#replace')
  await (await chooser).setFiles(fixture(10))
  await expect(page.locator('#frame-1')).toHaveAttribute('title', '10.svg')
  await page.click('#remove')
  await expect(page.locator('#open-print')).toBeDisabled()
  await page.click('#undo')
  await expectArt(page)
  await page.check('#crop')
  await page.click('#open-print')
  const svg = await readSvg(page)
  expect(svg).toContain('width="210mm" height="297mm"')
  expect(svg.match(/xlink:href="data:image\//g)).toHaveLength(8)
  expect(svg).toContain('xMidYMid slice')
  expect(svg).toContain('scale(-1 1)')
  await page.uncheck('#mirror')
  expect(await readSvg(page)).not.toContain('scale(-1 1)')
  await page.click('.close')
  await page.click('#source-examples')
  await page.click('#source-images')
  await expect(page.locator('#frame-1')).toHaveAttribute('title', '10.svg')
  await expectArt(page)
})

test('count changes keep imported originals and errors do not create partial output', async ({
  page,
}) => {
  await visit(page, '/?source=images&frames=8')
  await page.setInputFiles('#image-files', [...eight, fixture(9)])
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(page.locator('.film img')).toHaveCount(0)
  const bad = { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('invalid') }
  await page.setInputFiles('#image-files', [bad])
  await expect(page.getByRole('alert')).toHaveText(translations.ja.badImage)
  await page.click('#count-12')
  const files = Array.from({ length: 12 }, (_, i) => fixture(12 - i))
  await page.setInputFiles('#image-files', files)
  await expectArt(page)
  await expect(page.locator('#frame-10')).toHaveAttribute('title', '10.svg')
  await page.click('#count-8')
  await expect(page.locator('#open-print')).toBeDisabled()
  await expect(page.locator('.film img')).toHaveCount(12)
  await page.click('#frame-12')
  await expect(page.locator('.film img')).toHaveCount(12)
  await expect(page.locator('#frame-12')).toHaveAttribute('aria-current', 'step')
  await page.click('#move-left')
  await expect(page.locator('#frame-11')).toHaveAttribute('title', '12.jpg')
  await page.click('#count-12')
  await expectArt(page)
})

test('video validates byte cap, selection boundaries, and unique frame extraction', async ({
  page,
  browserName,
}) => {
  await visit(page, '/?source=video&frames=12')
  await page.setInputFiles('#video-file', {
    name: 'huge.mp4',
    mimeType: 'video/mp4',
    buffer: Buffer.alloc(10_000_001),
  })
  await expect(page.getByRole('alert')).toHaveText(translations.ja.tooLarge)
  await expect(page.locator('#open-print')).toBeDisabled()
  const ext = browserName === 'chromium' ? 'mp4' : 'webm'
  await page.setInputFiles('#video-file', 'tests/data/clock.' + ext)
  await expect(page.locator('#start')).toHaveValue('0')
  await page.fill('#start', '2')
  await page.fill('#end', '1')
  await expect(page.locator('#sample-video')).toBeDisabled()
  await expect(page.getByRole('alert')).toHaveText(translations.ja.badRange)
  await page.fill('#end', '3.25')
  await page.fill('#start', '1.25')
  await page.click('#sample-video')
  await expectArt(page)
  await expect(page.locator('#start')).toHaveValue('1.3')
  await expect(page.locator('#end')).toHaveValue('3.3')
  await expect(page.locator('#start')).toHaveAttribute('data-value', '1.25')
  await expect(page.locator('#frame-1')).toHaveAttribute('title', '1.3 s')
  await expect(page.locator('#frame-1')).toHaveAttribute('data-sample-time', '1.25')
  await expect(page.locator('#frame-12')).toHaveAttribute('title', '3.1 s')
  expect(Number(await page.locator('#frame-12').getAttribute('data-sample-time'))).toBeCloseTo(
    3.08333333,
    6,
  )
  const unique = await page
    .locator('.film img')
    .evaluateAll(els => new Set(els.map(img => img.getAttribute('src'))).size)
  expect(unique).toBe(12)
  await page.click('#mode-drum')
  await page.click('#open-print')
  const svg = await readSvg(page)
  expect(svg.match(/class="slit"/g)).toHaveLength(12)
  expect(svg.match(/data:image\/jpeg/g)).toHaveLength(12)
  await page.click('.close')
  await page.fill('#start', '0')
  await expect(page.locator('#open-print')).toBeDisabled()
  await page.click('#count-8')
  await page.click('#sample-video')
  await expectArt(page)
  await expect(page.locator('.film img')).toHaveCount(8)
})

const gifFile = (buffer: Buffer) => ({ name: 'loop.GIF', mimeType: 'image/gif', buffer })

test('the old loop stays live while sampling, and Cancel and Pause are respected', async ({ page }) => {
  await visit(page, '/?source=video&frames=12')
  await page.setInputFiles('#video-file', gifFile(twelve))
  await page.click('#sample-video')
  await expectArt(page)
  await page.click('#show-animation')
  const sim = page.locator('#simulator')
  await page.evaluate(() => {
    document.getElementById('count-8')!.click()
    document.getElementById('count-12')!.click()
  })
  await expect(page.locator('.workshop')).toHaveAttribute('data-count', '12')

  // Hold just the first GIF bitmap to make the in-flight controls testable
  // even when the tiny fixture would normally finish within a single frame.
  const holdNext = () =>
    page.evaluate(() => {
      window.createImageBitmap = new Proxy(window.createImageBitmap, {
        async apply(decode, owner, args) {
          if (args[0] instanceof Blob && args[0].type === 'image/gif') {
            window.createImageBitmap = decode
            await new Promise<void>(resolve =>
              window.addEventListener('test-decode', () => resolve(), { once: true }),
            )
          }
          return Reflect.apply(decode, owner, args)
        },
      })
    })
  const release = () => page.evaluate(() => window.dispatchEvent(new Event('test-decode')))
  await holdNext()
  await page.click('#count-16')
  await expect(page.locator('.workshop')).toHaveAttribute('data-busy', 'true')
  await expect(page.locator('#open-print')).toBeDisabled()
  await expect(sim).toHaveAttribute('data-count', '12')
  const frame = await sim.getAttribute('data-frame')
  await expect(sim).not.toHaveAttribute('data-frame', frame!)
  await page.click('.import-status button')
  await release()
  await expectArt(page)
  await expect(page.locator('#count-12')).toHaveAttribute('aria-pressed', 'true')
  await expect(sim).toHaveAttribute('data-playing', 'true')
  await holdNext()
  await page.click('#count-8')
  await page.click('#play')
  await release()
  await expectArt(page)
  await expect(sim).toHaveAttribute('data-playing', 'false')
  await expect(sim).toHaveAttribute('data-count', '8')
  await expect(page.locator('.film img')).toHaveCount(8)
})

for (const format of ['video', 'GIF']) {
  test(
    'changing frame count resamples a playing ' + format + ' without pausing',
    async ({ page, browserName }) => {
      await visit(page, '/?source=video&frames=12')
      const ext = browserName === 'chromium' ? 'mp4' : 'webm'
      await page.setInputFiles(
        '#video-file',
        format === 'GIF' ? gifFile(twelve) : 'tests/data/clock.' + ext,
      )
      await page.fill('#start', '0.125')
      await page.fill('#end', '0.875')
      await page.click('#sample-video')
      await expectArt(page)
      await page.click('#show-animation')
      const sim = page.locator('#simulator')
      await expect(sim).toHaveAttribute('data-playing', 'true')
      await sim.evaluate(el => {
        new MutationObserver(() => el.setAttribute('data-interrupted', 'true')).observe(el, {
          attributeFilter: ['data-playing'],
        })
        document.getElementById('count-16')!.click()
        document.getElementById('count-10')!.click()
      })
      await expect(page.locator('.workshop')).toHaveAttribute('data-count', '10')
      await expectArt(page)
      await expect(page.locator('.film img')).toHaveCount(10)
      await expect(page.locator('#frame-1')).toHaveAttribute('data-sample-time', '0.125')
      expect(Number(await page.locator('#frame-10').getAttribute('data-sample-time'))).toBeCloseTo(
        0.8,
        7,
      )
      await expect(sim).toHaveAttribute('data-count', '10')
      await expect(sim).toHaveAttribute('data-playing', 'true')
      const frame = await sim.getAttribute('data-frame')
      await expect(sim).not.toHaveAttribute('data-frame', frame!)
      await expect(sim).not.toHaveAttribute('data-interrupted', 'true')
    },
  )
}

test('GIF selection keeps delays, transparency, previous pixels and both printable toys', async ({
  page,
}) => {
  await visit(page, '/?source=video&frames=8&lang=ja')
  await expect(page.locator('#source-video')).toContainText('GIF')
  await page.setInputFiles('#video-file', gifFile(patches))
  const editor = page.locator('.video-editor')
  const preview = page.locator('#gif-preview')
  await expect(editor).toHaveAttribute('data-format', 'gif')
  await expect(editor).toHaveAttribute('data-duration', '0.8')
  await expect(editor).toHaveAttribute('data-gif-frames', '4')
  await expect(preview).toHaveAttribute('data-frame', '1')
  await expect(page.locator('#end')).toHaveValue('0.8')
  await page.click('#play-selection')
  await expect(preview).toHaveAttribute('data-frame', '4')
  await expect(page.locator('#play-selection')).toHaveAttribute('aria-pressed', 'false')
  await page.fill('#start', '0.1')
  await expect(preview).toHaveAttribute('data-frame', '2')
  await page.fill('#end', '0.4')
  await expect(preview).toHaveAttribute('data-frame', '3')
  await page.fill('#end', '0.5')
  await page.click('#sample-video')
  await expectArt(page)
  await expect(page.locator('#frame-1')).toHaveAttribute('title', '0.1 s')
  await expect(page.locator('#frame-8')).toHaveAttribute('title', '0.5 s')
  expect(Number(await page.locator('#frame-8').getAttribute('data-sample-time'))).toBeCloseTo(0.45, 7)
  const pictures = async () =>
    page.locator('.film img').evaluateAll(nodes => nodes.map(el => (el as HTMLImageElement).src))
  const rgba = async (uri: string) => {
    expect(uri).toMatch(/^data:image\/png;base64,/)
    const pixels = await sharp(Buffer.from(uri.split(',')[1], 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer()
    return pixels.toString('hex')
  }
  const parts = await Promise.all((await pictures()).map(rgba))
  const red = 'ff0000ff',
    green = '00ff00ff',
    blue = '0000ffff',
    empty = '00000000'
  const a = red + empty + empty,
    b = green + empty + empty,
    c = red + blue + empty,
    d = red + empty + green
  expect(parts).toEqual([b, b, b, b, c, c, d, d])
  await page.fill('#start', '0')
  await expect(page.locator('#open-print')).toBeDisabled()
  await page.fill('#end', '0.8')
  await page.click('#sample-video')
  await expectArt(page)
  const files = await pictures()
  expect(await Promise.all(files.map(rgba))).toEqual([a, b, b, c, d, d, d, d])
  for (const mode of ['disc', 'drum']) {
    await page.click('#mode-' + mode)
    await expectArt(page)
    await page.click('#open-print')
    const svg = await readSvg(page)
    expect(svg.match(/data:image\/png;base64,/g)).toHaveLength(8)
    for (const src of new Set(files)) expect(svg).toContain(src)
    await page.click('.close')
  }
})

test('a lone animation in Images opens the GIF editor while stills and batches stay in Images', async ({
  page,
}) => {
  await visit(page, '/?source=images&frames=12')
  await page.setInputFiles('#image-files', gifFile(twelve))
  await expect(page.locator('#source-video')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.video-editor')).toHaveAttribute('data-duration', '1')
  await page.click('#sample-video')
  await expectArt(page)
  expect(
    await page
      .locator('.film img')
      .evaluateAll(imgs => new Set(imgs.map(i => i.getAttribute('src'))).size),
  ).toBe(12)
  await page.click('#show-animation')
  await expect(page.locator('#simulator')).toHaveAttribute('data-playing', 'true')
  await page.click('#play')
  await page.click('#count-16')
  await expect(page.locator('#open-print')).toBeDisabled()
  await page.click('#sample-video')
  await expectArt(page)
  await expect(page.locator('.film img')).toHaveCount(16)
  await page.click('#source-images')
  await page.setInputFiles('#image-files', gifFile(single))
  await expect(page.locator('.film img')).toHaveCount(1)
  await page.setInputFiles('#image-files', [gifFile(twelve), gifFile(patches)])
  await expect(page.locator('.film img')).toHaveCount(3)
  await expect(page.locator('#source-images')).toHaveAttribute('aria-pressed', 'true')
  await page.click('#source-video')
  await expectArt(page)
  await expect(page.locator('.film img')).toHaveCount(16)
})

test('an invalid or cancelled GIF never replaces the loaded pictures', async ({ page }) => {
  await visit(page, '/?source=video&frames=8')
  await page.setInputFiles('#video-file', gifFile(patches))
  await page.click('#sample-video')
  await expectArt(page)
  for (const [value, issue] of [
    [single, 'stillGif'],
    [Buffer.from('broken'), 'badGif'],
    [Buffer.alloc(10_000_001), 'tooLarge'],
  ] as const) {
    await page.setInputFiles('#video-file', gifFile(value))
    await expect(page.getByRole('alert')).toHaveAttribute('data-error', issue)
    await expect(page.locator('.film img')).toHaveCount(8)
    await expect(page.locator('.video-editor')).toHaveAttribute('data-duration', '0.8')
  }
  await page.evaluate(() => {
    document.getElementById('sample-video')!.click()
    document.getElementById('source-images')!.click()
  })
  await page.setInputFiles('#image-files', eight)
  await expectArt(page)
  await expect(page.locator('#frame-1')).toHaveAttribute('title', '1.svg')
  await page.click('#source-video')
  await expectArt(page)
})

test('changing the sheet resizes both sides of a disc but keeps the 50 mm ruler', async ({ page }) => {
  await visit(page, '/?lang=ja&mode=disc&frames=12')
  await page.click('#open-print')
  const measure = page.locator('.measure b')
  await expect(measure).toHaveText('127.5')
  await page.selectOption('#paper', 'A3')
  await expect(measure).toHaveText('180.3')
  await page.selectOption('#paper', 'A2')
  await expect(measure).toHaveText('255')
  for (const side of ['front', 'back']) {
    await page.click('#print-' + side)
    const svg = await readSvg(page)
    expect(svg).toContain('width="420mm" height="594mm"')
    expect(svg).toContain('Ø 255 mm')
    expect(svg).toContain('translate(210 297) scale(2)')
    expect(svg).toContain('translate(-63.75 -63.75) scale(0.1275)')
    expect(svg.match(/class="cut-stop" cy="-29.325"/g)).toHaveLength(12)
    expect(svg).toContain('scale(0.5)')
    expect(svg).toContain('M-50-2V0H0V-2')
  }
  await page.selectOption('#paper', 'A4')
  await expect(measure).toHaveText('127.5')
})

test('printable disc and star back have the same V cuts and save together', async ({ page }) => {
  await visit(page, '/?lang=ja&mode=disc&frames=10')
  await page.click('#open-print')
  await expect(page.locator('#print-front')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#mirror')).toBeChecked()
  await page.selectOption('#paper', 'A3')
  await page.uncheck('#mirror')
  const front = await readSvg(page)
  expect(front).toContain('width="297mm" height="420mm"')
  expect(front).toContain('Ø 150.3 mm')
  expect(front).not.toContain('scale(-1 1)')
  await page.click('#print-back')
  await expect(page.locator('#print-back')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#mirror')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toContainText(translations.ja.backText)
  const back = await readSvg(page)
  expect(back).toContain('id="disc-back"')
  expect(back).toContain('width="297mm" height="420mm"')
  const rim = (s: string) => s.match(/id="cut-rim" d="([^"]+)"/)?.[1]
  expect(rim(front)?.match(/L/g)).toHaveLength(20)
  expect(rim(back)).toBe(rim(front))
  const [kit] = await Promise.all([page.waitForEvent('download'), page.click('#download-kit')])
  expect(kit.suggestedFilename()).toBe('guruguruscope-disc-10-A3-kit.zip')
  const files = unzipSync(await readFile(await kit.path()))
  expect(Object.keys(files)).toHaveLength(2)
  expect(strFromU8(files['guruguruscope-disc-10-A3.svg']) === front).toBe(true)
  expect(strFromU8(files['guruguruscope-back-10-A3.svg']) === back).toBe(true)
  await page.click('#print-front')
  await expect(page.locator('#mirror')).not.toBeChecked()
  await expect(page.locator('#print-now')).toBeEnabled()
})

test('printable drum and base share diameter, custom pages keep mm units', async ({ page }) => {
  await visit(page, '/?lang=en&mode=drum&frames=16')
  await page.click('#open-print')
  await page.selectOption('#paper', 'custom')
  await page.fill('#paper-height', '220')
  await expect(page.getByRole('alert')).toHaveText(translations.en.sizeError)
  await expect(page.locator('#download-svg')).toHaveCount(0)
  await page.fill('#paper-width', '420')
  await page.fill('#paper-height', '594')
  const strips = await readSvg(page)
  expect(strips).toContain('width="594mm" height="420mm"')
  expect(strips).toContain('Ø 340 mm')
  expect(strips.match(/class="slit"/g)).toHaveLength(16)
  expect(strips.match(/class="cut-strip"/g)).toHaveLength(2)
  expect(strips.match(/class="base-tab"/g)).toHaveLength(3)
  expect(strips.match(/class="fold-tabs"/g)).toHaveLength(3)
  expect(strips).toContain(translations.en.foldLine)
  await page.click('#print-base')
  const base = await readSvg(page)
  expect(base).toContain('width="420mm" height="594mm"')
  expect(base).toContain('Ø 340 mm')
  expect(base).not.toContain('class="slit"')
  expect(base.match(/class="glue-target"/g)).toHaveLength(3)
  expect(base.match(/class="string-hole"/g)).toHaveLength(3)
  expect(base).toContain(translations.en.baseText)
  expect(base).toContain(translations.en.hang)
  await page.click('#print-cover')
  const cover = await readSvg(page)
  expect(cover).toContain('width="594mm" height="420mm"')
  expect(cover).toContain('Ø 340 mm')
  expect(cover.match(/class="slit"/g)).toHaveLength(16)
  expect(cover.match(/class="base-tab"/g)).toHaveLength(3)
  expect(cover).toContain(translations.en.coverText)
  const [kit] = await Promise.all([page.waitForEvent('download'), page.click('#download-kit')])
  expect(kit.suggestedFilename()).toMatch(/-kit.zip$/)
  const files = unzipSync(await readFile(await kit.path()))
  expect(Object.keys(files)).toHaveLength(3)
  const extract = (name: string) => strFromU8(files['guruguruscope-' + name + '.svg'])
  expect(extract('drum-16-594x420') === strips).toBe(true)
  expect(extract('base-16-420x594') === base).toBe(true)
  expect(extract('cover-16-594x420') === cover).toBe(true)
})

test('all languages, guide, GIF deep link and persistent locale', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          document.documentElement.dataset.copied = text
        },
      },
    })
  })
  await page.goto('/?frames=10&mode=drum')
  const menu = ['ja', 'en', 'zh', 'ko'] as const
  for (const selector of ['#welcome-language', '#language']) {
    expect(
      await page
        .locator(selector + ' option')
        .evaluateAll(options => options.map(o => o.getAttribute('value'))),
    ).toEqual(menu)
  }
  await page.click('#sound-off')
  const heading = page.getByRole('heading', { level: 1 })
  const logo = heading.locator('img')
  const originalHeight = await heading.evaluate(el => el.getBoundingClientRect().height)
  let english: string | undefined
  for (const lang of menu) {
    await page.selectOption('#language', lang)
    const japanese = lang === 'ja'
    await expect(heading).toHaveAccessibleName(japanese ? 'ぐるぐるすこーぷ' : 'GuruGuruScope')
    await expect(page).toHaveTitle(japanese ? 'ぐるぐるすこーぷ | GuruGuruScope' : 'GuruGuruScope')
    await expect(logo).toHaveAttribute('src', japanese ? '/art/logo.webp' : '/art/logo-latin.webp')
    await logo.evaluate((img: HTMLImageElement) => img.decode())
    expect(await heading.evaluate(el => el.getBoundingClientRect().height)).toBeCloseTo(
      originalHeight,
      0,
    )
    await expect(page.locator('#play')).toHaveText(translations[lang].play)
    await expect(page.locator('html')).toHaveAttribute('lang', lang === 'zh' ? 'zh-CN' : lang)
    await page.click('#help')
    const t = translations[lang]
    const help = page.getByRole('dialog')
    const toggle = help.locator('.dialog-content > .options:first-child')
    await expect(toggle).toBeInViewport()
    await expect(toggle).toHaveAccessibleName(t.chooseType)
    await expect(toggle.getByRole('button', { name: t.drum })).toHaveAttribute('aria-pressed', 'true')
    await expect(help).toContainText(t.drumHow1)
    await expect(help).toContainText(t.drumGlue)
    await expect(help.locator('.dialog-content > .assembly li')).toHaveCount(4)
    await expect(help).toContainText(t.drumHow3)
    await help.locator('.picture-help summary').click()
    await expect(help.locator('.picture-help')).toContainText(t.insertJoin)
    await expect(help.locator('.picture-help .assembly li')).toHaveCount(3)
    await expect(help.locator('.intro img')).toHaveAttribute('src', '/art/drum.webp')
    const history = help.locator('.dialog-content > .toy-history:last-child')
    const expectStoryArt = async (mode: 'disc' | 'drum', alt: string) => {
      const picture = history.getByRole('img', { name: alt })
      await expect(picture).toHaveAttribute('src', `/art/history-${mode}.webp`)
      await history.scrollIntoViewIfNeeded()
      await expect(picture).toBeInViewport()
      await picture.evaluate((img: HTMLImageElement) => img.decode())
      expect(await history.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true)
    }
    await expect(history.getByRole('heading', { name: t.historyTitle })).toBeVisible()
    await expect(history.locator('p')).toHaveText(t.drumHistory)
    await expect(history).toContainText('1834')
    await expect(history).not.toContainText(t.discHistory)
    await expectStoryArt('drum', t.drumHistoryArt)
    const disc = toggle.getByRole('button', { name: t.disc })
    await disc.click()
    await expect(disc).toHaveAttribute('aria-pressed', 'true')
    await expect(help).toContainText(t.discHow1)
    await expect(help.locator('.assembly li')).toHaveCount(3)
    await expect(help).toContainText(t.tryMirror)
    await expect(help.locator('.intro img')).toHaveAttribute('src', '/art/disc.webp')
    await expect(history.locator('p')).toHaveText(t.discHistory)
    await expect(history).toContainText('1832')
    await expect(history).not.toContainText(t.drumHistory)
    await expectStoryArt('disc', t.discHistoryArt)
    await page.click('.close')
    await expect(page.locator('.workshop')).toHaveAttribute('data-mode', 'drum')
    await page.click('#ai-guide')
    await expect(page.getByRole('link', { name: t.agentGuide })).toHaveAttribute('href', '/llms.txt')
    const note = page.getByRole('textbox')
    await expect(note).toHaveAttribute('lang', 'en')
    const value = await note.inputValue()
    const lines = value.split('\n')
    const url = new URL(lines.pop()!)
    expect(url.search).toBe('?lang=' + lang + '&mode=drum&frames=10&source=video')
    const body = lines.join('\n')
    english ??= body
    expect(body).toBe(english)
    expect(body).toMatch(/^Create exactly 10 frames/)
    expect(body).toContain('GuruGuruScope')
    expect(body).toMatch(/If possible, deliver one animated GIF .*10 MB/)
    expect(body).toContain('same delay for each frame')
    expect(body).toContain('If you cannot make an animated GIF, deliver exactly 10 separate PNG files')
    expect(body).toContain('01.png through 10.png')
    expect(body).toMatch(/#video-file.*#sample-video/)
    expect(body).toMatch(/#source-images.*#image-files/)
    expect(body).not.toMatch(/\bsvg\b/i)
    expect(body).not.toMatch(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u)
    await page.click('#copy-prompt')
    await expect(page.locator('#copy-prompt')).toHaveText(translations[lang].copied)
    await expect(page.locator('html')).toHaveAttribute('data-copied', value)
    await page.click('.close')
  }
  await page.selectOption('#language', 'ko')
  await page.reload()
  await page.click('#sound-off')
  await expect(page.locator('#language')).toHaveValue('ko')
  await expect(heading).toHaveAccessibleName('GuruGuruScope')
  const instructions = await page.request.get('/llms.txt')
  const guide = await instructions.text()
  expect(guide).toMatch(/^# GuruGuruScope\r?\n/)
  expect(guide).toMatch(/^\p{ASCII}+$/u)
  expect(guide).toContain('#image-files')
  expect(guide).toContain('animated GIF')
  const controlMap = await page.request.get('/agent.json')
  const { video } = (await controlMap.json()).input
  expect(video.maxBytes).toBe(10_000_000)
  expect(video.accept).toContain('image/gif')
  expect(video.animatedGif.previewFrame).toBe('#gif-preview[data-frame]')
})

test('the AI prompt link works with a full GIF loop and numbered PNGs', async ({ page }) => {
  await visit(page, '/?mode=disc&frames=12&lang=en')
  await page.click('#ai-guide')
  const note = await page.getByRole('textbox').inputValue()
  const link = note.split('\n').at(-1)!
  await visit(page, link)
  await page.setInputFiles('#video-file', gifFile(twelve))
  await page.click('#sample-video')
  await expectArt(page)
  await expect(page.locator('.film img')).toHaveCount(12)
  await page.click('#play')
  await expect(page.locator('#simulator')).toHaveAttribute('data-playing', 'true')

  await page.click('#count-8')
  await page.click('#ai-guide')
  const fallback = await page.getByRole('textbox').inputValue()
  expect(fallback).toContain('exactly 8 separate PNG files')
  expect(fallback).toContain('01.png through 08.png')
  await visit(page, fallback.split('\n').at(-1)!)
  await page.click('#source-images')
  const pngs = await Promise.all(
    eight.map(async (path, i) => ({
      name: `0${8 - i}.png`,
      mimeType: 'image/png',
      buffer: await sharp(path).png().toBuffer(),
    })),
  )
  await page.setInputFiles('#image-files', pngs)
  await expectArt(page)
  await expect(page.locator('#frame-1')).toHaveAttribute('title', '01.png')
  await expect(page.locator('#frame-8')).toHaveAttribute('title', '08.png')
  await page.click('#play')
  await expect(page.locator('#simulator')).toHaveAttribute('data-playing', 'true')
})

test('stage drag, keyboard and sound toggles', async ({ page }) => {
  await visit(page, '/')
  await expectArt(page)
  const slider = page.locator('.spin-zone')
  await slider.focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('#simulator')).toHaveAttribute('data-frame', '2')
  await page.keyboard.press('Space')
  await expect(page.locator('#simulator')).toHaveAttribute('data-playing', 'true')
  await page.keyboard.press('Space')
  await page.click('#frame-1')
  await slider.scrollIntoViewIfNeeded()
  const r = await slider.boundingBox()
  if (!r) throw new Error('missing toy')
  await page.mouse.move(r.x + r.width / 2, r.y + r.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(r.x + r.width * 0.81, r.y + r.height * 0.425, { steps: 10 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  await expect(page.locator('#simulator')).not.toHaveAttribute('data-frame', '1')
  await page.click('#sound')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true')
  await page.click('#sound')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'false')
})

test('accessible controls for keyboard and agents', async ({ page }) => {
  await page.goto('/')
  await expectArt(page)
  for (const id of [
    '',
    'main',
    'help',
    'open-print',
    'ai-guide',
    'view-angle',
    'peek',
    'peek-slow',
    'peek-picture',
    'source-images',
    'source-video',
  ]) {
    if (id && id !== 'main') await page.click('#' + id)
    const scan = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(
      scan.violations.map(issue => ({ id: issue.id, nodes: issue.nodes.map(n => n.target) })),
    ).toEqual([])
    if (await page.getByRole('dialog').count()) await page.click('.close')
  }
})

test('the credit follows the film and the help switch fits the smallest screen', async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize({ width: 1280, height: 1200 })
  await visit(page, '/?lang=ja')
  await expectArt(page)
  const credit = page.getByRole('contentinfo')
  await expect(credit).toHaveCSS('text-align', isMobile ? 'center' : 'right')
  await expect(credit).toBeInViewport()
  expect(
    await credit.evaluate(el => Math.abs(el.getBoundingClientRect().bottom - innerHeight)),
  ).toBeLessThan(2)

  await page.setViewportSize({ width: 300, height: 600 })
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(credit).not.toBeInViewport()
  await page.click('#help')
  const tabs = page.locator('.help-dialog .options button')
  await expect(tabs).toHaveCount(2)
  for (const tab of await tabs.all()) {
    await expect(tab).toBeInViewport({ ratio: 1 })
    const lines = await tab.evaluate(async el => {
      await document.fonts.ready
      const range = document.createRange()
      range.selectNodeContents(el)
      return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size
    })
    expect(lines).toBe(1)
  }
  await tabs.last().click()
  await expect(page.getByRole('dialog')).toContainText(translations.ja.drumHow1)
  await page.click('.close')
  await credit.scrollIntoViewIfNeeded()
  await expect(credit).toBeInViewport()
  await expect(credit).toHaveCSS('text-align', 'center')
})

test('portrait and landscape controls fit and respond to touch or pointer', async ({
  page,
  isMobile,
}) => {
  await visit(page, '/?mode=drum&lang=ko&frames=10')
  await expectArt(page)
  const push = async (id: string) => (isMobile ? page.locator(id).tap() : page.click(id))
  for (const [width, height] of [
    [320, 568],
    [393, 852],
    [844, 390],
    [768, 1024],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(async () => {
      await document.fonts.ready
      await Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {})))
    })
    const box = await page.locator('.stage').boundingBox()
    const peek = await page.locator('#peek').boundingBox()
    if (!box || !peek) throw new Error('No preview')
    expect(peek.x + peek.width).toBeLessThanOrEqual(box.x + box.width)
    const credit = page.getByRole('contentinfo')
    await expect(credit).toHaveText('©2026 jun')
    await expect(credit).toHaveCSS('position', 'static')
    await expect(credit).toHaveCSS('background-color', /transparent|rgba\(0, 0, 0, 0\)/)
    await expect(credit).toHaveCSS('text-align', 'center')
    const layout = await credit.evaluate(el => ({
      top: el.getBoundingClientRect().top,
      contentBottom: document.querySelector('main')!.getBoundingClientRect().bottom,
      gap: document.documentElement.scrollHeight - el.getBoundingClientRect().bottom - window.scrollY,
    }))
    expect(layout.top).toBeGreaterThanOrEqual(layout.contentBottom - 1)
    expect(Math.abs(layout.gap)).toBeLessThan(2)
    expect(
      await page
        .locator('h1 img')
        .evaluate(
          (img: HTMLImageElement) =>
            img.complete &&
            img.naturalWidth === Number(img.getAttribute('width')) &&
            img.naturalHeight === Number(img.getAttribute('height')),
        ),
    ).toBe(true)
    expect(await page.evaluate(() => document.body.scrollWidth <= innerWidth)).toBe(true)
    await push('#expand')
    await expect(page.locator('.stage-card')).toHaveAttribute('aria-modal', 'true')
    await expect(page.locator('#speed')).toBeInViewport()
    await push('#peek')
    await expect(page.locator('#simulator')).toHaveAttribute('data-view', 'peek')
    await push('#peek')
    await push('#expand')
    await push('#play')
  }
  await push('#source-images')
  await page.setInputFiles('#image-files', [...eight, fixture(9), fixture(10)])
  await expectArt(page)
  await push('#show-animation')
  await expect(page.locator('#simulator')).toBeInViewport()
  await expect(page.locator('#simulator')).toHaveAttribute('data-playing', 'true')
})

test('cancelling a load or changing media does not leave stale frames', async ({
  page,
  browserName,
}) => {
  await visit(page, '/?source=video')
  await page.setInputFiles(
    '#video-file',
    'tests/data/clock.' + (browserName === 'chromium' ? 'mp4' : 'webm'),
  )
  await page.waitForSelector('#sample-video:enabled')
  await page.evaluate(() => {
    document.getElementById('sample-video')!.click()
    document.getElementById('source-images')!.click()
  })
  await expect(page.locator('#open-print')).toBeDisabled()
  await page.click('#count-8')
  await page.setInputFiles('#image-files', eight)
  await expectArt(page)
  await page.click('#source-video')
  await expect(page.locator('#open-print')).toBeDisabled()
  await page.click('#source-images')
  await expect(page.locator('#frame-1')).toHaveAttribute('title', '1.svg')
})

test('an agent can batch selection of the model, frame count and artwork', async ({ page }) => {
  await visit(page, '/')
  await expectArt(page)
  for (const [mode, count, sample] of [
    ['drum', 10, 'seal'],
    ['disc', 8, 'horse'],
    ['disc', 16, 'rabbit'],
    ['drum', 12, 'seal'],
  ] as const) {
    await page.evaluate(
      ids => {
        for (const id of ids) document.getElementById(id)!.click()
      },
      ['mode-' + mode, 'count-' + count, 'sample-' + sample],
    )
    await expect(page.locator('.workshop')).toHaveAttribute('data-count', String(count))
    await expect(page.locator('.workshop')).toHaveAttribute('data-mode', mode)
    await expect(page.locator('.film img')).toHaveCount(count)
    await expect(page.locator('#frame-1')).toHaveAttribute('title', sample + '-01')
    await expect(page.locator('#simulator')).toHaveAttribute('data-playing', 'true')
    await expectArt(page)
  }
})

test('paper rendering survives a lost graphics context or missing models', async ({
  page,
  browserName,
}) => {
  const simulateLoss = browserName === 'chromium'
  if (!simulateLoss) await page.route('**/*.glb', route => route.abort())
  await visit(page, '/')
  await expectArt(page)
  const model = page.locator('[data-layer=model]')
  const paper = page.locator('[data-layer=paper]')
  if (simulateLoss) {
    await expect(model).toHaveCSS('visibility', 'visible')
    await model.evaluate((el: HTMLCanvasElement) => {
      const extension = el.getContext('webgl2')!.getExtension('WEBGL_lose_context')!
      window.addEventListener('test-restore', () => extension.restoreContext(), { once: true })
      extension.loseContext()
    })
    await expect(paper).toHaveCSS('visibility', 'visible')
  }
  await page.click('#mode-drum')
  await page.click('#count-10')
  await expectArt(page)
  await page.click('#play')
  await expect(page.locator('#simulator')).not.toHaveAttribute('data-frame', '1')
  await page.click('#play')
  await expect(paper).toHaveCSS('visibility', 'visible')
  await expect(model).toHaveCSS('visibility', 'hidden')
  expect(
    await paper.evaluate((el: HTMLCanvasElement) => {
      const ctx = el.getContext('2d')!
      return ctx.getImageData(el.width * 0.5, el.height * 0.5, 1, 1).data[3]
    }),
  ).toBeGreaterThan(0)
  if (simulateLoss) {
    await page.evaluate(() => window.dispatchEvent(new Event('test-restore')))
    await expect(model).toHaveCSS('visibility', 'visible')
    await expect(paper).toHaveCSS('visibility', 'hidden')
  }
})

test('both red curtains reach inside the sound panel in portrait and landscape', async ({ page }) => {
  await page.goto('/?lang=ja')
  const stage = page.locator('.sound-illustration')
  for (const [width, height] of [
    [1280, 850],
    [390, 844],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height })
    const { data, info } = await sharp(await stage.screenshot({ scale: 'css' }))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    // Sample inside the panel, beyond the tips previously visible at the corners.
    for (const side of ['left', 'right']) {
      let red = 0
      for (let x = Math.ceil(info.width * 0.12); x < info.width * 0.2; x++) {
        const column = side === 'left' ? x : info.width - 1 - x
        for (let y = 2; y < 9; y++) {
          const i = 3 * (info.width * y + column)
          if (data[i] > 110 && data[i] > 2 * Math.max(data[i + 1], data[i + 2])) red++
        }
      }
      expect(red, `${width}px ${side} curtain`).toBeGreaterThan(12)
    }
    await expect(page.locator('#welcome-language')).toBeInViewport()
    await expect(stage.locator('.close')).toBeInViewport()
  }
})

test('sound is opt-in on every visit, including Escape and a change of language', async ({
  page,
  browserName,
}) => {
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play
    HTMLMediaElement.prototype.play = function () {
      const data = document.documentElement.dataset
      data.attempts = (data.attempts ?? '') + this.src + ' '
      if (this.src.endsWith('/waltz.mp3')) {
        this.addEventListener('playing', () => (data.music = 'playing'))
        this.addEventListener('pause', () => (data.music = 'silent'))
      }
      return play.call(this)
    }
  })
  const attempts = () => page.locator('html').getAttribute('data-attempts')
  await page.goto('/')
  await expect(page.getByRole('dialog')).toHaveAccessibleName(translations.ja.soundAsk)
  for (const [name, heads] of [
    ['pair', 2],
    ['single', 1],
  ] as const) {
    const note = page.locator('.sound-medal .note-' + name)
    await expect(note).toBeVisible()
    await expect(note).toHaveCSS('stroke', 'none')
    await expect(note.locator('ellipse')).toHaveCount(heads)
    await expect(note.locator('path')).toHaveCount(1)
  }
  await page.keyboard.press('Space')
  await expect(page.locator('#simulator')).toHaveAttribute('data-playing', 'false')
  for (const code of ['en', 'zh', 'ko', 'ja'] as const) {
    await page.selectOption('#welcome-language', code)
    await expect(page.getByRole('dialog')).toHaveAccessibleName(translations[code].soundAsk)
    await expect(page.locator('#sound-on')).toHaveText(translations[code].soundYes)
    await expect(page.locator('#sound-off')).toHaveText(translations[code].soundNo)
    await expect(page.locator('#language')).toHaveValue(code)
    await expect(page.locator('h1 img')).toHaveAttribute(
      'alt',
      code === 'ja' ? 'ぐるぐるすこーぷ' : 'GuruGuruScope',
    )
  }
  expect(await attempts()).toBeNull()
  await page.keyboard.press('Escape')
  await expect(page.locator('#sound-dialog')).toHaveCount(0)
  await page.click('#play')
  expect(await attempts()).toBeNull()
  await page.reload()
  await page.click('#sound-on')
  await expect(page.locator('#sound')).toHaveAttribute('aria-pressed', 'true')
  expect(await attempts()).toContain('/audio/waltz.mp3')
  expect(await attempts()).toContain('/audio/ding.mp3')
  if (browserName === 'chromium')
    await expect(page.locator('html')).toHaveAttribute('data-music', 'playing')
  await page.click('#sound')
  if (browserName === 'chromium')
    await expect(page.locator('html')).toHaveAttribute('data-music', 'silent')
  const history = await attempts()
  await page.click('#next')
  expect(await attempts()).toEqual(history)
  await page.reload()
  await page.click('#sound-off')
  await page.click('#sample-seal')
  expect(await attempts()).toBeNull()
})

test('the first visible rotor stays on one renderer even with a slow model download', async ({
  page,
  browserName,
}) => {
  const gpu = browserName === 'chromium'
  let release!: () => void
  const hold = new Promise<void>(resolve => (release = resolve))
  let requests = 0
  if (gpu)
    await page.route('**/models/*.glb', async route => {
      requests++
      await hold
      await route.continue()
    })
  await page.addInitScript(() => {
    const observe = new MutationObserver(records => {
      for (const r of records) {
        const el = r.target as HTMLElement
        if (el.tagName === 'CANVAS' && el.style.visibility === 'visible') {
          const first = document.documentElement.dataset
          if (first.firstLayer && first.firstLayer !== el.dataset.layer) first.switched = 'true'
          first.firstLayer = el.dataset.layer
        }
      }
    })
    observe.observe(document, { subtree: true, attributes: true, attributeFilter: ['style'] })
  })
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const model = page.locator('[data-layer=model]'),
    flat = page.locator('[data-layer=paper]')
  try {
    await page.locator('#sound-off').waitFor()
    await page.evaluate(() => document.fonts.ready)
    const before = await page.locator('.theater').boundingBox()
    await page.click('#sound-off')
    if (gpu) {
      await expect.poll(() => requests).toBe(3)
      await expect(page.locator('.theater')).toHaveAttribute('aria-busy', 'true')
      await expect(model).toHaveCSS('visibility', 'hidden')
      await expect(flat).toHaveCSS('visibility', 'hidden')
      await expect(page.locator('html')).not.toHaveAttribute('data-first-layer', 'paper')
    }
    release()
    await expectArt(page)
    if (gpu) await expect(model).toHaveCSS('visibility', 'visible')
    await expect(page.locator('html')).toHaveAttribute('data-first-layer', /paper|model/)
    await expect(page.locator('html')).not.toHaveAttribute('data-switched', 'true')
    expect(await page.locator('.theater').boundingBox()).toEqual(before)
  } finally {
    release()
  }
})

test('Japanese controls, setup, help, AI instructions and print dialogs use kana', async ({ page }) => {
  await page.goto('/?lang=ja')
  const noKanji = async () => {
    const text = await page.evaluate(() =>
      [
        document.body.textContent,
        document.title,
        ...Array.from(document.querySelectorAll('[title],[aria-label],[alt]'), n => [
          n.getAttribute('title'),
          n.getAttribute('aria-label'),
          n.getAttribute('alt'),
        ]),
        ...Array.from(document.querySelectorAll('textarea'), n => n.value),
      ].join(' '),
    )
    expect(text).not.toMatch(/\p{Script=Han}/u)
    expect(text).not.toMatch(/\bsvg\b/i)
  }
  await expect(page.locator('#sound-dialog')).toBeVisible()
  await noKanji()
  await page.click('#sound-off')
  await expect(page.locator('#open-print')).toHaveText('プリントようの がぞう')
  for (const key of [
    '#help',
    '#ai-guide',
    '#open-print',
    '#view-angle',
    '#mode-drum',
    '#open-print',
    '#peek',
    '#peek-slow',
    '#peek-picture',
    '#peek',
    '#source-images',
    '#source-video',
  ]) {
    await page.click(key)
    await noKanji()
    if (key === '#open-print') {
      await expect(page.locator('#download-svg')).toHaveText('がぞうをほぞん')
      await page.emulateMedia({ media: 'print' })
      await expect(page.locator('.credit')).toBeHidden()
      // A reserved scrollbar must never scale a portrait base and its
      // landscape strips by different amounts on the way to the printer.
      await expect(page.locator('#print-now')).toBeEnabled()
      const size = await page.locator('#print-preview').evaluate(el => {
        const { width, height } = el.getBoundingClientRect()
        return [width, height].map(n => Math.round((n * 25.4) / 96))
      })
      expect(size).toEqual((await page.locator('#print-back').count()) ? [210, 297] : [297, 210])
      expect(
        await page.evaluate(() => getComputedStyle(document.documentElement).scrollbarGutter),
      ).not.toContain('stable')
      await page.emulateMedia({ media: 'screen' })
    }
    if (await page.locator('dialog[open]').count()) await page.click('dialog .close')
  }
})

test('through the moving slits, eye and slow views sample the actual imported art', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await visit(page, '/?mode=drum&source=images&frames=8')
  const red = '#eb2417',
    blue = '#133ce7'
  await page.setInputFiles(
    '#image-files',
    Array.from({ length: 8 }, (_, i) => ({
      name: i + 1 + '.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><rect width="128" height="128" fill="' +
          (i % 2 ? blue : red) +
          '"/></svg>',
      ),
    })),
  )
  await expectArt(page)
  const sim = page.locator('#simulator')
  const colors = async () => {
    const snap = await page.locator('.stage').screenshot()
    const { data, info } = await sharp(snap).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    const sample = (x: number) => {
      const i = (Math.floor(info.width * x) + info.width * Math.floor(info.height * 0.5)) * 3
      return [data[i], data[i + 1], data[i + 2]]
    }
    return { centre: sample(0.5), side: sample(0.56) }
  }
  await page.click('#peek')
  await expect(sim).toHaveAttribute('data-optics', 'eye')
  await page.click('#frame-1')
  let shot = await colors()
  expect(shot.centre[0]).toBeGreaterThan(180)
  expect(shot.centre[2]).toBeLessThan(100)
  expect(shot.side[0]).toBeGreaterThan(180)
  await page.click('#peek-slow')
  shot = await colors()
  expect(shot.centre[0]).toBeGreaterThan(180)
  expect(shot.side[0]).toBeLessThan(115)
  await page.click('#next')
  expect((await colors()).centre[2]).toBeGreaterThan(175)
  await page.click('#peek-eye')
  await page.locator('#eye-distance').fill('96')
  await page.click('#mode-disc')
  await expectArt(page)
  expect((await colors()).centre[2]).toBeGreaterThan(175)
  await page.click('#previous')
  expect((await colors()).centre[0]).toBeGreaterThan(180)
  await page.click('#peek-picture')
  await expect(sim).toHaveAttribute('data-optics', 'picture')
  await expect(page.locator('.lens')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(sim).toHaveAttribute('data-view', 'spin')
})

test('pausing keeps each drawing centred on its own panel across the eyepiece', async ({
  page,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  // Exercise the canvas projection as well as the WebGL shader.
  if (browserName === 'firefox') await page.route('**/*.glb', route => route.abort())
  await visit(page, '/?source=images&frames=12')
  const marker = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><circle cx="64" cy="64" r="13" fill="#1030f8"/></svg>',
  )
  await page.setInputFiles(
    '#image-files',
    Array.from({ length: 12 }, (_, i) => ({
      name: i + '.svg',
      mimeType: 'image/svg+xml',
      buffer: marker,
    })),
  )
  await expectArt(page)
  await page.click('#peek')
  const screen = page.locator('.theater')
  const sim = page.locator('#simulator')
  for (const mode of ['disc', 'drum'] as const) {
    if (mode === 'drum') {
      await page.click('#mode-drum')
      await expectArt(page)
      await page.click('#play')
    }
    await page.fill('#eye-distance', '0')
    await expect(sim).toHaveAttribute('data-playing', 'true')
    if (mode === 'disc') await page.click('#play')
    else {
      await page.focus('.spin-zone')
      await page.keyboard.press('Space')
    }
    await expect(sim).toHaveAttribute('data-playing', 'false')
    const aspect = await screen.evaluate(el => el.clientWidth / el.clientHeight)
    const cam = eyeCamera(mode, 12, aspect, 0, false)
    // Project the printed centres on the reflected disc or far cylinder.
    // Checking only the middle drawing would miss a shift on either side.
    const check = async (steps: number[]) => {
      const { data, info } = await sharp(await screen.screenshot())
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      for (const step of steps) {
        const angle = step / cam.units
        const radius = cam.drum ? cam.inner : cam.radius * discCenter
        const distance = cam.z + cam.inner * Math.cos(angle)
        const scale = cam.drum ? cam.depth / distance : 1
        const x = radius * Math.sin(angle) * scale
        const y = cam.drum
          ? (drumCenter - cam.eye) * scale - cam.slope * cam.depth
          : radius * (1 - Math.cos(angle))
        const col = Math.floor(info.width * (0.5 + x / cam.width))
        const row = Math.floor(info.height * (0.5 + y / cam.height))
        const i = 3 * (row * info.width + col)
        expect.soft(data[i + 2] - data[i], `${mode} at ${step} pitches`).toBeGreaterThan(100)
      }
    }
    await check([-1, 0, 1])
    if (mode === 'drum') {
      await page.click('#peek-slow')
      await page.click('#peek-eye')
    }
    await page.click('#frame-1')
    await page
      .locator('.spin-zone')
      .evaluate(el =>
        el.dispatchEvent(new WheelEvent('wheel', { deltaY: 25, bubbles: true, cancelable: true })),
      )
    await check(cam.drum ? [-0.25, 0.75] : [-0.75, 0.25])
  }
})

test('a spinning disc keeps sweeping past the eye during the last part of the zoom', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await visit(page, '/?mode=disc&frames=12&view=mirror')
  await expectArt(page)
  const stage = page.locator('.theater')
  await page.clock.fastForward(1050)
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await page.click('#play')
  await page.clock.fastForward(50)
  await page.click('#peek')
  await expect(stage).toHaveAttribute('data-camera', 'moving')
  // Advance in small steps so that the playback timer never treats a gap
  // between frames as a backgrounded tab.
  for (let i = 0; i < 7; i++) await page.clock.fastForward(100)
  const positions: number[] = []
  for (let i = 0; i < 12; i++) {
    await page.clock.fastForward(16)
    const {
      data,
      info: { width, height },
    } = await sharp(await stage.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    // Gold edges and the bright reflection stand out against the dark
    // back. A slot fixed on the centre ray would never cross either side.
    const y = Math.floor(height * 0.5)
    let sum = 0,
      pixels = 0
    for (let x = Math.floor(width * 0.07); x < width * 0.93; x++) {
      if (data[3 * (y * width + x)] > 145) {
        sum += x
        pixels++
      }
    }
    if (pixels > 0.015 * width && pixels < 0.22 * width) positions.push(sum / (pixels * width))
  }
  expect(Math.min(...positions)).toBeLessThan(0.35)
  expect(Math.max(...positions)).toBeGreaterThan(0.65)
  await page.clock.fastForward(500)
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await expect(page.locator('#simulator')).toHaveAttribute('data-playing', 'true')
})

test('slits travel with fractional rotation even while the same picture is held', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await visit(page, '/?mode=disc&frames=12')
  await expectArt(page)
  await page.click('#peek')
  const screen = page.locator('.theater')
  const offset = (deltaY: number) =>
    page
      .locator('.spin-zone')
      .evaluate(
        (zone, deltaY) =>
          zone.dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })),
        deltaY,
      )
  for (const mode of ['disc', 'drum'] as const) {
    if (mode === 'drum') await page.click('#mode-drum')
    await expectArt(page)
    await page.click('#frame-1')
    const { w, h } = await screen.evaluate(node => ({ w: node.clientWidth, h: node.clientHeight }))
    const cam = eyeCamera(mode, 12, w / h, 34, false)
    // Project a point near the outside of a reflected slit, or on the
    // opposite wall of the drum. On the drum this point must move left.
    const projectSlot = (step: number) => {
      if (cam.drum) {
        const a = -step / cam.units
        const distance = cam.z + cam.inner * Math.cos(a)
        return [
          0.5 + (cam.inner * Math.sin(a) * cam.depth) / (distance * cam.width),
          0.5 + (((26 - cam.eye) / distance - cam.slope) * cam.depth) / cam.height,
        ]
      }
      const a = (step - 0.5) / cam.units
      const r = 0.875
      return [
        0.5 + (r * cam.radius * Math.sin(a)) / cam.width,
        0.5 + ((discCenter - r * Math.cos(a)) * cam.radius) / cam.height,
      ]
    }
    const locations = [projectSlot(0), projectSlot(0.25)]
    const read = async () => {
      await expect(page.locator('#simulator')).toHaveAttribute('data-frame', '1')
      const { data, info } = await sharp(await screen.screenshot())
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true })
      return locations.map(([x, y]) => {
        let contrast = 0
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const k =
              3 * (Math.floor(info.width * x) + dx + (Math.floor(info.height * y) + dy) * info.width)
            // Glass is cooler than cream paper. A hole in the navy wall is darker.
            contrast += cam.drum ? -data[k + 2] : data[k + 2] - data[k]
          }
        return contrast / 9
      })
    }
    const before = await read()
    await offset(25)
    const after = await read()
    await offset(-25)
    const restored = await read()
    const difference = cam.drum ? 14 : 45
    expect(before[0] - after[0], mode + ' leaves the original slot position').toBeGreaterThan(difference)
    expect(after[1] - before[1], mode + ' crosses the next quarter pitch').toBeGreaterThan(difference)
    expect(restored[0] - after[0], mode + ' reverses the slot motion').toBeGreaterThan(difference)
  }
})

test('the mouse wheel turns the toy without stealing browser zoom or page scroll', async ({
  page,
  browserName,
}) => {
  await visit(page, '/?lang=ja&mode=disc&frames=12')
  await expectArt(page)
  const sim = page.locator('#simulator')
  const zone = page.locator('.spin-zone')
  async function dispatch(y: number, mode = 0, ctrl = false, x = 0) {
    return zone.evaluate(
      (el, [deltaY, deltaMode, ctrlKey, deltaX]) => {
        const event = new WheelEvent('wheel', {
          cancelable: true,
          bubbles: true,
          deltaY,
          deltaMode,
          ctrlKey: !!ctrlKey,
          deltaX,
        })
        el.dispatchEvent(event)
        return event.defaultPrevented
      },
      [y, mode, ctrl ? 1 : 0, x],
    )
  }
  await zone.hover()
  const top = await page.evaluate(() => scrollY)
  // WebKit's mobile input emulation supports touch but not a hardware wheel.
  if (browserName === 'webkit') expect(await dispatch(100)).toBe(true)
  else await page.mouse.wheel(0, 100)
  await expect(sim).toHaveAttribute('data-frame', '2')
  expect(await page.evaluate(() => scrollY)).toEqual(top)
  expect(await dispatch(-3, 1)).toBe(true)
  await expect(sim).toHaveAttribute('data-frame', '1')
  await dispatch(-120)
  await expect(sim).toHaveAttribute('data-frame', '12')
  await dispatch(0, 0, false, 100)
  await expect(sim).toHaveAttribute('data-frame', '1')
  expect(await dispatch(100, 0, true)).toBe(false)
  await page.click('#mode-drum')
  await expectArt(page)
  await page.click('#frame-1')
  for (let i = 0; i < 10; i++) await dispatch(10)
  await expect(sim).toHaveAttribute('data-frame', '2')
  await page.click('#peek')
  await expect(sim).toHaveAttribute('data-playing', 'true')
  await dispatch(100)
  await expect(sim).toHaveAttribute('data-playing', 'false')
  await page.click('#peek-slow')
  await page.click('#frame-1')
  await dispatch(100)
  await expect(sim).toHaveAttribute('data-frame', '1')
  for (let i = 0; i < 11; i++) await dispatch(100)
  await expect(sim).toHaveAttribute('data-frame', '2')
  await page.click('#peek')
  await page.click('#source-images')
  expect(await dispatch(100)).toBe(false)
  await page.evaluate(() => scrollTo(0, 0))
  if (browserName !== 'webkit') {
    await page.mouse.move(4, 20)
    await page.mouse.wheel(0, 130)
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0)
  }
})

test('the rear slots and the standing mirror follow the original left and right sides of imported frames', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await visit(page, '/?view=mirror&frames=8')
  const sim = page.locator('#simulator')
  const glass = page.locator('#view-angle')
  await expectArt(page)
  await expect(glass).toHaveAttribute('aria-pressed', 'true')
  await expect(sim).toHaveAttribute('data-mirror', 'true')
  await expect(page.locator('.lens')).toBeHidden()
  await page.click('#source-images')
  const red = '#f2200c',
    blue = '#1031e8'
  await page.setInputFiles(
    '#image-files',
    Array.from({ length: 8 }, (_, i) => ({
      name: i + 1 + '.svg',
      mimeType: 'image/svg+xml',
      buffer: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><rect width="80" height="160" fill="${i % 2 ? blue : red}"/><rect x="80" width="80" height="160" fill="${i % 2 ? red : blue}"/></svg>`,
      ),
    })),
  )
  await expectArt(page)
  await page.click('#frame-1')
  if ((await glass.getAttribute('aria-pressed')) === 'false') await glass.click()
  const canvas = page.locator('.theater')
  const pixels = async () => {
    const { data, info } = await sharp(await canvas.screenshot())
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    return (x: number, y: number) => {
      const i = 3 * (Math.floor(info.width * x) + info.width * Math.floor(info.height * y))
      return [data[i], data[i + 1], data[i + 2]]
    }
  }
  const overview = async () => {
    const { width: w, height: h } = await canvas.evaluate(e => ({
      width: e.clientWidth,
      height: e.clientHeight,
    }))
    const pose = mirrorPose(8, w / h, { mirror: 1, slow: false, travel: 0, instant: 0, zoom: 34 }, h)
    const at = await pixels()
    const sample = (x: number, y: number, mirrored: boolean) => {
      const q = mirrored ? reflect(pose, x, y, -0.02) : { x, y, z: 0.02 }
      const point = project(pose, q.x, q.y, q.z)
      return at(0.5 + (point.x * h) / (2 * pose.size * w), 0.5 + point.y / (2 * pose.size))
    }
    return [sample(-0.08, discCenter, true), sample(0.08, discCenter, true), sample(0, 0.5, false)]
  }
  const check = (left: number[], right: number[]) => {
    expect(left[0] - left[2]).toBeGreaterThan(100)
    expect(right[2] - right[0]).toBeGreaterThan(100)
  }
  const [a, b, dark] = await overview()
  check(a, b)
  expect(dark[0]).toBeLessThan(70)
  expect(dark[2]).toBeGreaterThan(dark[0])
  await page.click('#next')
  const [frame2Left, frame2Right] = await overview()
  check(frame2Right, frame2Left)
  await page.click('#peek')
  await page.click('#frame-1')
  const eye = await pixels()
  check(eye(0.46, 0.5), eye(0.54, 0.5))
  await page.click('#peek-slow')
  await page.click('#frame-1')
  const slow = await pixels()
  check(slow(0.494, 0.5), slow(0.506, 0.5))
  expect(slow(0.57, 0.5)[0]).toBeLessThan(110)
  await page.click('#peek')
  await expect(glass).toHaveAttribute('aria-pressed', 'true')
  await glass.click()
  await expect(page.locator('.lens')).toBeVisible()
  await page.click('#mode-drum')
  await expectArt(page)
  await expect(sim).toHaveAttribute('data-mirror', 'false')
  await expect(glass).toHaveAttribute('aria-pressed', 'false')
  await glass.click()
  await expect(glass).toHaveAttribute('aria-pressed', 'true')
  await expect(sim).toHaveAttribute('data-mirror', 'false')
  await page.click('#mode-disc')
  await expectArt(page)
  await expect(glass).toHaveAttribute('aria-pressed', 'false')
  await expect(sim).toHaveAttribute('data-mirror', 'false')
})

test('a missing mirror asset keeps the main disc and the paper mirror usable', async ({
  page,
  browserName,
}) => {
  await page.route('**/models/disc-mirror.glb', route => route.abort())
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await visit(page, '/')
  await expectArt(page)
  const model = page.locator('[data-layer=model]')
  const paper = page.locator('[data-layer=paper]')
  if (browserName === 'chromium') await expect(model).toHaveCSS('visibility', 'visible')
  await page.click('#view-angle')
  await expect(paper).toHaveCSS('visibility', 'visible')
  const halves = await paper.evaluate((canvas: HTMLCanvasElement) => {
    const c = canvas.getContext('2d')!
    return [0, 1].map(n =>
      c
        .getImageData((n * canvas.width) / 2, 0, canvas.width / 2, canvas.height)
        .data.some((a, i) => i % 4 === 3 && a > 0),
    )
  })
  expect(halves).toEqual([true, true])
  await page.click('#view-angle')
  if (browserName === 'chromium') await expect(model).toHaveCSS('visibility', 'visible')
})

test('turning towards the mirror, grabbing either disc and backing out of the approach', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await visit(page, '/?frames=12')
  await expectArt(page)
  const sim = page.locator('#simulator')
  const stage = page.locator('.theater')
  const layout = page.getByRole('button', { name: translations.ja.side, exact: true })
  const turn = page.locator('#view-angle')
  await expect(sim).toHaveAttribute('data-mirror', 'false')
  await page.click('#peek')
  await expect(sim).toHaveAttribute('data-mirror', 'true')
  await expect(stage).toHaveAttribute('data-camera', 'moving')
  await page.click('#peek')
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await expect(sim).toHaveAttribute('data-mirror', 'false')
  await page.click('#frame-1')
  await layout.click()
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await stage.scrollIntoViewIfNeeded()
  const r = await stage.boundingBox()
  if (!r) throw Error('No visible disc')
  const pose = mirrorPose(
    12,
    r.width / r.height,
    { mirror: 1, zoom: 34, travel: 0, instant: 0, slow: false },
    r.height,
  )
  const image = reflect(pose, 0, 0, -0.02)
  const k = r.height / (2 * pose.size)
  for (const center of [project(pose, 0, 0, 0.02), project(pose, image.x, image.y, image.z)]) {
    await page.click('#frame-1')
    await stage.scrollIntoViewIfNeeded()
    const pos = (await stage.boundingBox())!
    const x = pos.x + r.width / 2 + center.x * k
    const y = pos.y + r.height / 2 + center.y * k
    const d = 0.62 * k * center.scale
    await page.mouse.move(x, y - d)
    await page.mouse.down()
    await page.mouse.move(x + d, y, { steps: 6 })
    await expect(sim).toHaveAttribute('data-frame', '4')
    await page.mouse.up()
  }
  await page.click('#peek')
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await expect(sim).toHaveAttribute('data-optics', 'eye')
  await page.click('#peek')
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await expect(turn).toHaveAttribute('aria-pressed', 'true')
  await expect(turn).toHaveAccessibleName(translations.ja.straight)
  await turn.click()
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await expect(sim).toHaveAttribute('data-mirror', 'false')
  await page.click('#peek')
  await expect(stage).toHaveAttribute('data-camera', 'moving')
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await expect(sim).toHaveAttribute('data-mirror', 'true')
  await expect(sim).toHaveAttribute('data-optics', 'eye')
  await page.keyboard.press('Escape')
  await expect(stage).toHaveAttribute('data-camera', 'ready')
  await expect(sim).toHaveAttribute('data-mirror', 'false')
  await expect(layout).toHaveAttribute('aria-pressed', 'false')
})
