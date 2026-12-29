import { discArt, discBackArt, drumArt, drumCover, svgScene } from './toys'
import { type Count, type Fit, type Frame, type Mode, mm } from '../core/model'

export type Surface = {
  mode: Mode
  count: Count
  artwork: HTMLCanvasElement
  cover: HTMLCanvasElement
}

export async function rasterize(svg: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  const image = new Image()
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('artwork'))
      image.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(image, 0, 0)
    // Fixed paper grain, so specks track the paper when it spins.
    const bits = ctx.getImageData(0, 0, canvas.width, canvas.height)
    let k = 3821
    for (let i = 0; i < bits.data.length; i += 4) {
      k = (Math.imul(k, 1664525) + 1013904223) >>> 0
      const w = ((k >>> 23) + ((k >>> 11) & 511)) * 0.034 - 17
      bits.data[i] += w
      bits.data[i + 1] += w
      bits.data[i + 2] += w
    }
    ctx.putImageData(bits, 0, 0)
    return canvas
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function paint(mode: Mode, count: Count, frames: Frame[], fit: Fit): Promise<Surface> {
  if (mode === 'disc') {
    const [artwork, cover] = await Promise.all([
      rasterize(svgScene(1000, 1000, discArt(count, frames, fit), 1536)),
      rasterize(svgScene(1000, 1000, discBackArt(count), 1024)),
    ])
    return { mode, count, artwork, cover }
  }
  const width = mm.diameter[count] * Math.PI
  const [artwork, cover] = await Promise.all([
    rasterize(svgScene(width, mm.drumWall, drumArt(count, frames, fit), 3072)),
    rasterize(svgScene(width, mm.drumWall, drumCover(count), 2048)),
  ])
  return { mode, count, artwork, cover }
}
