import sharp from 'sharp'
const art = 'assets/illustration/'
for (const name of ['stage', 'portrait']) {
  await sharp(art + name + '.png')
    .webp({ quality: 88 })
    .toFile('public/art/' + name + '.webp')
}
await sharp(art + 'brush-logo.png')
  .trim({ threshold: 12 })
  .resize({ width: 1000 })
  .webp({ quality: 94 })
  .toFile('public/art/logo.webp')
const clear = { r: 0, g: 0, b: 0, alpha: 0 }
// Keep the full illustration and reserve equal space when switching stories.
for (const name of ['history-disc', 'history-drum']) {
  await sharp(art + name + '.png')
    .resize(960, 440, { fit: 'contain', background: clear })
    .webp({ quality: 84, alphaQuality: 90, smartSubsample: true, effort: 5 })
    .toFile('public/art/' + name + '.webp')
}
// Reserve the tent's space on the same canvas as the Japanese wordmark.
// This keeps the layout and clipping identical while the next image loads.
await sharp(art + 'brush-logo-latin.png')
  .trim({ threshold: 12 })
  .resize(840, 195, { fit: 'contain', background: clear })
  .extend({ left: 160, background: clear })
  .webp({ quality: 94 })
  .toFile('public/art/logo-latin.webp')
await sharp(art + 'logo.png')
  .extract({ left: 0, top: 150, width: 343, height: 430 })
  .resize(160, 168, { fit: 'contain', background: '#fff5dd' })
  .extend({ top: 12, bottom: 12, right: 16, left: 16, background: '#fff5dd' })
  .flatten({ background: '#fff5dd' })
  .png()
  .toFile('public/art/icon.png')
const w = 480,
  h = 480
const buf = Buffer.alloc(w * h)
let state = 1
function rand() {
  state = (Math.imul(state, 1664525) + 1013904223) >>> 0
  return state / 4294967296
}
for (let i = 0; i < w * h; i++)
  buf[i] = Math.max(0, Math.min(255, Math.round((rand() + rand() + rand() - 1.5) * 120 + 127)))
const img = sharp(buf, { raw: { width: w, height: h, channels: 1 } })
const soft = await img.clone().blur(0.75).raw().toBuffer()
for (let i = 0; i < w * h; i++)
  buf[i] = Math.min(255, Math.max(0, (buf[i] - 127) * 0.5 + (soft[3 * i] - 127) * 2.5 + 127))
await sharp(buf, { raw: { width: w, height: h, channels: 1 } })
  .webp({ quality: 80 })
  .toFile('public/art/grain.webp')
