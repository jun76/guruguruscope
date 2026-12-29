import { expect, test, type Page } from '@playwright/test'
import { PDFDocument, Duplex, PrintScaling } from 'pdf-lib'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { translations } from '../../src/i18n'

async function save(page: Page, selector: string, filename: string) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)])
  expect(file.suggestedFilename()).toBe(filename)
  return readFile(await file.path())
}

async function checkPdf(page: Page, name: string, expected: [number, number][]) {
  const pdf = await PDFDocument.load(await save(page, '#download-pdf', name + '-kit.pdf'))
  const settings = pdf.catalog.getOrCreateViewerPreferences()
  expect(settings.getPrintScaling()).toBe(PrintScaling.None)
  expect(settings.getDuplex()).toBe(Duplex.Simplex)
  expect(pdf.getPageCount()).toBe(expected.length)
  for (const [i, sheet] of pdf.getPages().entries()) {
    const { width, height } = sheet.getSize()
    expect((width * 25.4) / 72).toBeCloseTo(expected[i][0], 5)
    expect((height * 25.4) / 72).toBeCloseTo(expected[i][1], 5)
  }
  await expect(page.locator('#download-pdf')).toBeEnabled()
  await expect(page.getByRole('alert')).toHaveCount(0)
}

test('a giant disc saves the selected view, both sides in the kit, and all four print pages', async ({
  page,
  browserName,
}) => {
  await page.goto('/?mode=disc&lang=ja&frames=12&sample=rabbit')
  await page.click('#sound-off')
  await page.click('#open-print')
  await expect(page.locator('#print-insert')).toHaveCount(0)
  await expect(page.locator('#giant')).not.toBeChecked()
  await expect(page.locator('#giant')).toHaveAccessibleName(translations.ja.giant)
  await checkPdf(page, 'guruguruscope-disc-12-A4', Array(2).fill([210, 297]))
  await expect(page.locator('#enlarge')).toHaveCount(0)
  await page.check('#giant')
  await expect(page.locator('.measure b')).toHaveText('255')
  await expect(page.locator('.join-guide')).toContainText('6 mm')
  await expect(page.locator('#print-now')).toBeEnabled()
  await expect(page.locator('.kit-actions')).toContainText('8まい')
  await expect(page.locator('.page-picker button')).toHaveCount(4)
  await page.click('#print-sheet-4')
  await expect(page.locator('#print-sheet-4')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#print-preview')).toHaveAttribute('alt', /4まいめ/)
  const stem = 'guruguruscope-disc-12-A4-giant'
  const fourth = await save(page, '#download-svg', stem + '-4of4.svg')
  expect(fourth.toString()).toContain('Ø 255 mm')
  expect(fourth.toString()).not.toContain('<text')
  if (browserName === 'chromium') {
    const systemPrint = await PDFDocument.load(
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    )
    expect(systemPrint.getPageCount()).toBe(4)
  }
  await page.click('#print-back')
  await expect(page.locator('#print-now')).toBeEnabled()
  const zipped = unzipSync(await save(page, '#download-kit', stem + '-kit.zip'))
  expect(Object.keys(zipped)).toHaveLength(8)
  expect(fourth.equals(zipped[stem + '-4of4.svg'])).toBe(true)
  await checkPdf(page, stem, Array(8).fill([210, 297]))
  await page.uncheck('#giant')
  await expect(page.locator('.join-guide')).toHaveCount(0)
  await expect(page.locator('.page-picker')).toHaveCount(0)
  await expect(page.locator('#download-svg')).toHaveAttribute('download', 'guruguruscope-back-12-A4.svg')
  await expect(page.locator('.measure b')).toHaveText('127.5')
})

test('ten imported frames remain whole across four strips and the PDF includes a portrait base', async ({
  page,
}) => {
  const uploads: string[] = []
  page.on('request', req => {
    if (!['GET', 'HEAD'].includes(req.method())) uploads.push(req.method())
  })
  await page.goto('/?mode=drum&lang=en&frames=10&source=images')
  await page.click('#sound-off')
  await page.setInputFiles(
    '#image-files',
    Array.from({ length: 10 }, (_, i) => `tests/data/${i + 1}${['.svg', '.png', '.jpg'][i % 3]}`),
  )
  await page.click('#open-print')
  await page.selectOption('#paper', 'custom')
  await page.fill('#paper-height', '290')
  await expect(page.locator('.workshop[data-diameter-mm]')).toHaveCount(0)
  await expect(page.locator('#download-kit')).toBeDisabled()
  await expect(page.locator('#download-pdf')).toBeDisabled()
  await page.fill('#paper-width', '341.25')
  await page.fill('#paper-height', '228.5')
  await expect(page.locator('#paper-width')).toHaveValue('341.3')
  await expect(page.locator('#paper-width')).toHaveAttribute('data-value', '341.25')
  await expect(page.locator('.measure b')).toHaveText('115.6')
  const strip: [number, number] = [341.25, 228.5]
  const base: [number, number] = [228.5, 341.25]
  const stem = 'guruguruscope-drum-10-341.25x228.5'
  await checkPdf(page, stem, [strip, base, strip])
  await page.check('#giant')
  await expect(page.locator('#print-strips')).toHaveText(translations.en.giantBands)
  await expect(page.locator('.measure b')).toHaveText('231.2')
  const files = unzipSync(await save(page, '#download-kit', stem + '-giant-kit.zip'))
  expect(Object.keys(files)).toHaveLength(12)
  for (let i = 1; i <= 4; i++) {
    const svg = strFromU8(files[stem + '-giant-' + i + 'of4.svg'])
    expect(svg).toContain('Ø 231.2 mm')
    expect(svg.match(/<image /g)).toHaveLength(i % 2 === 1 ? 3 : 2)
  }
  await page.click('#print-base')
  await page.click('#print-sheet-2')
  await expect(page.locator('#print-now')).toBeEnabled()
  await expect(page.locator('.proof')).toContainText('228.5 × 341.3 mm')
  await checkPdf(page, stem + '-giant', [
    ...Array(4).fill(strip),
    ...Array(4).fill(base),
    ...Array(4).fill(strip),
  ])
  expect(uploads).toEqual([])
})

test('Pictures only prints a replaceable liner and limits both downloads to its sheets', async ({
  page,
  browserName,
}) => {
  await page.goto('/?mode=drum&lang=ja&frames=10&source=images')
  await page.click('#sound-off')
  await page.setInputFiles(
    '#image-files',
    Array.from({ length: 10 }, (_, i) => `tests/data/${i + 1}${['.svg', '.png', '.jpg'][i % 3]}`),
  )
  await page.click('#open-print')
  const insert = page.getByRole('button', { name: 'えがらだけ', exact: true })
  await insert.click()
  await expect(insert).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#print-diameter')).toHaveText('106.3')
  await expect(page.locator('.sheet-settings')).toContainText(translations.ja.insertFit)
  await expect(page.locator('#print-now')).toBeEnabled()
  const stem = 'guruguruscope-insert-10-A4'
  const one = await save(page, '#download-svg', stem + '.svg')
  expect(one.toString().match(/class="cut-insert"/g)).toHaveLength(2)
  expect(one.toString().match(/<image /g)).toHaveLength(10)
  expect(one.toString()).not.toMatch(/class="(?:slit|base-tab|join-tab)"|\p{Script=Han}/u)
  const zip = unzipSync(await save(page, '#download-kit', stem + '-kit.zip'))
  expect(Object.keys(zip)).toEqual([stem + '.svg'])
  expect(one.equals(zip[stem + '.svg'])).toBe(true)
  await checkPdf(page, stem, [[297, 210]])
  await page.check('#giant')
  await expect(page.locator('#print-now')).toBeEnabled()
  await expect(page.locator('.kit-actions')).toContainText('4まい')
  await expect(page.locator('.join-guide')).toHaveCount(0)
  await page.click('.fold summary')
  await expect(page.locator('.fold')).toContainText(translations.ja.insertCurl)
  await page.click('#print-sheet-3')
  const third = await save(page, '#download-svg', stem + '-giant-3of4.svg')
  const giant = unzipSync(await save(page, '#download-kit', stem + '-giant-kit.zip'))
  expect(Object.keys(giant)).toHaveLength(4)
  expect(third.equals(giant[stem + '-giant-3of4.svg'])).toBe(true)
  for (let i = 1; i <= 4; i++) {
    const pageSvg = strFromU8(giant[stem + '-giant-' + i + 'of4.svg'])
    expect(pageSvg.match(/<image /g)).toHaveLength(i % 2 === 1 ? 3 : 2)
    expect(pageSvg.match(/class="cut-insert"/g)).toHaveLength(1)
    expect(pageSvg).not.toContain('class="slit"')
  }
  await checkPdf(page, stem + '-giant', Array(4).fill([297, 210]))
  if (browserName === 'chromium') {
    const print = await PDFDocument.load(
      await page.pdf({ preferCSSPageSize: true, printBackground: true }),
    )
    expect(print.getPageCount()).toBe(4)
  }
  await page.click('#print-base')
  await expect(page.locator('.kit-actions')).toContainText('12まい')
  await expect(page.locator('.join-guide')).toContainText('6 mm')
  await expect(page.locator('.fold')).toContainText(translations.ja.drumHow3)
  await page.uncheck('#giant')
  await expect(page.locator('.kit-actions')).toContainText('3まい')
  await expect(page.locator('#print-now')).toBeEnabled()
})

test('changing the paper, frame count and toy keeps a single live diameter', async ({ page }) => {
  await page.goto('/?mode=disc&lang=ja&frames=8')
  await page.click('#sound-off')
  const setup = page.locator('.diameter b')
  const workshop = page.locator('.workshop')
  const measure = page.locator('#print-diameter')
  for (const [count, cm, mm] of [
    [8, 8.5, 85],
    [10, 10.6, 106.25],
    [12, 12.8, 127.5],
    [16, 17, 170],
  ]) {
    await page.click('#count-' + count)
    await expect(setup).toHaveText(String(cm))
    await expect(workshop).toHaveAttribute('data-diameter-mm', String(mm))
  }
  await page.click('#open-print')
  await expect(measure).toHaveText('170')
  await page.selectOption('#paper', 'A3')
  await expect(measure).toHaveText('240.4')
  await page.selectOption('#paper', 'A2')
  await expect(measure).toHaveText('340')
  await expect(page.locator('#enlarge')).toHaveCount(0)
  await page.click('.print-dialog .close')
  await expect(setup).toHaveText('34')
  await page.click('#count-10')
  await expect(setup).toHaveText('21.3')
  await page.click('#mode-drum')
  await page.click('#open-print')
  await expect(page.locator('#paper')).toHaveValue('A2')
  await expect(page.locator('#enlarge')).toHaveCount(0)
  await expect(measure).toHaveText('212.5')
  await page.check('#giant')
  for (const part of ['strips', 'base', 'cover', 'insert']) {
    await page.click('#print-' + part)
    await expect(measure).toHaveText('425')
    await expect(page.locator('#print-now')).toBeEnabled()
  }
  await page.click('.print-dialog .close')
  await expect(setup).toHaveText('42.5')
  await page.click('#count-8')
  await expect(setup).toHaveText('34')
  await expect(workshop).toHaveAttribute('data-diameter-mm', '340')
  await page.setViewportSize({ width: 320, height: 640 })
  await page.click('#count-16')
  await page.click('#open-print')
  await page.selectOption('#paper', 'B0')
  await expect(measure).toHaveText('1666.8')
  await page.click('.print-dialog .close')
  await expect(setup).toHaveText('166.7')
  await page.evaluate(() => document.fonts.ready)
  const heading = await page.locator('#setup-2').boundingBox()
  expect(heading!.height).toBeLessThan(32)
})
