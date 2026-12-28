import { execFileSync } from 'node:child_process'
import { writeFile, mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const root = 'tests/data'
await mkdir(root, { recursive: true })
const svgFor = (i, wide = false) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide ? 400 : 200} 200"><rect width="100%" height="200" fill="#107976"/><circle cx="${wide ? 200 : 100}" cy="100" r="85" fill="#ffcd51"/><text fill="#151e3a" x="${wide ? 200 : 100}" y="143" text-anchor="middle" font-weight="bold" font-size="120" font-family="sans-serif">${i}</text></svg>`
for (let i = 1; i <= 16; i++) {
  const svg = svgFor(i, i % 2 === 0)
  const image = sharp(Buffer.from(svg))
  if (i % 3 === 1) await writeFile(`${root}/${i}.svg`, svg)
  if (i % 3 === 2) await image.png().toFile(`${root}/${i}.png`)
  if (i % 3 === 0) await image.jpeg({ quality: 90 }).toFile(`${root}/${i}.jpg`)
}
const args = [
  '-y',
  '-loglevel',
  'error',
  '-f',
  'lavfi',
  '-i',
  'testsrc2=size=320x180:rate=24:duration=4',
  '-vf',
  "drawtext=text='%{n}':x=(w-tw)/2:y=(h-th)/2:fontsize=90:fontcolor=white:bordercolor=black:borderw=3",
  '-threads',
  '2',
]
for (const type of ['webm', 'mp4']) {
  execFileSync('ffmpeg', [
    ...args,
    ...(type === 'webm'
      ? ['-c:v', 'libvpx', '-b:v', '240k', '-g', '12']
      : ['-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '12']),
    `${root}/clock.${type}`,
  ])
}
