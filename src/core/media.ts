import { type Count, type Frame, maxVideoBytes } from './model'
import { displayNumber } from './display'
import { type Gif, gifIndex, gifPatch, gifRenderer, isGif, parseGif } from './gif'

export const imageAccept =
  'image/png,image/jpeg,image/webp,image/avif,image/gif,image/svg+xml,image/bmp,image/heic,image/heif,.heic,.heif,.png,.jpg,.jpeg,.webp,.avif,.gif,.svg,.bmp'
export const videoAccept = 'video/*,image/gif,.gif,.mp4,.webm,.mov,.m4v'
const imageOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
export const sortFiles = (files: File[]) => [...files].sort((a, b) => imageOrder.compare(a.name, b.name))

export function validateVideo(file: Pick<File, 'size' | 'type' | 'name'>) {
  if (file.size > maxVideoBytes) return 'tooLarge'
  if (
    !file.size ||
    !(isGif(file) || file.type.startsWith('video/') || /\.(webm|m4v|mov|mp4|ogv|ogg)$/i.test(file.name))
  )
    return 'badVideo'
  return null
}
export function times(start: number, end: number, count: Count) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= end)
    throw new Error('badRange')
  return Array.from({ length: count }, (_, i) => start + ((end - start) * i) / count)
}

// Never place source SVG markup or filenames in the exported XML. A browser image
// decode and canvas pass remove scripts, linked resources and EXIF data.
function still(source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement, name: string): Frame {
  const [w, h] =
    source instanceof HTMLVideoElement
      ? [source.videoWidth, source.videoHeight]
      : source instanceof HTMLImageElement
        ? [source.naturalWidth, source.naturalHeight]
        : [source.width, source.height]
  if (!w || !h) throw new Error('decode')
  const canvas = document.createElement('canvas')
  const k = Math.min(768 / Math.max(w, h), source instanceof HTMLImageElement ? 2.5 : 1)
  canvas.width = Math.max(1, Math.round(w * k))
  canvas.height = Math.max(1, Math.round(h * k))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  const video = source instanceof HTMLVideoElement
  if (video) {
    // Some media backends report a completed seek while their first drawable
    // buffer is still empty. Detect missing pixels before JPEG turns them black.
    const alpha = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let drawn = false
    for (let i = 3; i < alpha.length; i += 4)
      if (alpha[i] !== 0) {
        drawn = true
        break
      }
    if (!drawn) throw new Error('emptyFrame')
  }
  let uri = video ? '' : canvas.toDataURL('image/png')
  let opaque = video
  if (!video && uri.length > 195000) {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    opaque = true
    for (let i = 3; i < pixels.length; i += 4)
      if (pixels[i] !== 255) {
        opaque = false
        break
      }
  }
  if (opaque) uri = canvas.toDataURL('image/jpeg', 0.93)
  canvas.width = canvas.height = 1
  if (!uri.startsWith('data:image/')) throw new Error('decode')
  return { name, uri }
}

async function imageFile(file: File, signal: AbortSignal) {
  if (
    !file.size ||
    !(
      file.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|svg|bmp|heic|heif)$/i.test(file.name)
    )
  )
    throw new Error('badImage')
  let src: Blob = file
  if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
    const doc = new DOMParser().parseFromString(await file.text(), 'image/svg+xml')
    const svg = doc.documentElement
    if (
      svg.localName !== 'svg' ||
      svg.namespaceURI !== 'http://www.w3.org/2000/svg' ||
      svg.querySelector('parsererror, foreignObject, script')
    )
      throw new Error('badImage')
    const box = (svg.getAttribute('viewBox') ?? '').trim().split(/[ ,]+/).map(Number)
    if (box.length === 4 && box[2] > 0 && box[3] > 0) {
      const scale = 768 / Math.max(box[2], box[3])
      svg.setAttribute('width', String(box[2] * scale))
      svg.setAttribute('height', String(box[3] * scale))
    } else if (!svg.getAttribute('width') || !svg.getAttribute('height')) {
      svg.setAttribute('width', '768')
      svg.setAttribute('height', '768')
    }
    src = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
  }
  const url = URL.createObjectURL(src)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
    signal.throwIfAborted()
    return still(image, file.name)
  } finally {
    image.src = ''
    URL.revokeObjectURL(url)
  }
}

export async function readPictures(
  files: File[],
  signal: AbortSignal,
  progress: (done: number) => void,
) {
  const frames: Frame[] = []
  for (const file of sortFiles(files)) {
    signal.throwIfAborted()
    frames.push(await imageFile(file, signal))
    progress(frames.length)
  }
  return frames
}

export async function openGif(file: File, signal: AbortSignal) {
  const data = await file.arrayBuffer()
  signal.throwIfAborted()
  const gif = parseGif(data)
  // Validate the first bitmap before replacing an existing clip.
  const first = await createImageBitmap(gifPatch(gif, gif.frames[0]))
  first.close()
  signal.throwIfAborted()
  return gif
}

export function gifSamples(gif: Gif, start: number, end: number, count: Count) {
  // Centisecond rounding in e.g. a 12 fps GIF alternates 80 and 90 ms.
  // Keep every pose exactly once when the entire evenly timed loop fits.
  const oneToOne =
    start === 0 &&
    end === gif.duration &&
    count === gif.frames.length &&
    gif.frames.every((f, i) => Math.abs(f.until - ((i + 1) * gif.duration * 100) / count) < 1)
  return times(start, end, count).map((time, i) => ({
    time,
    index: oneToOne ? i : gifIndex(gif, time),
  }))
}

export async function sampleGif(
  gif: Gif,
  start: number,
  end: number,
  count: Count,
  signal: AbortSignal,
  progress: (done: number) => void,
) {
  const renderer = gifRenderer(gif)
  const frames: Frame[] = []
  let last = -1
  try {
    for (const { time, index } of gifSamples(gif, start, end, count)) {
      signal.throwIfAborted()
      const name = `${displayNumber(time)} s`
      // A long hold can cover several sample points.
      const frame =
        index === last ? { ...frames.at(-1)!, name } : still(await renderer.draw(index, signal), name)
      frames.push({ ...frame, sampleTime: time })
      last = index
      progress(frames.length)
    }
    return frames
  } finally {
    renderer.close()
  }
}

// Attach listeners before changing currentTime. Even a cached frame can seek synchronously.
function waitFor(
  video: HTMLVideoElement,
  events: string[],
  signal: AbortSignal,
  ready: () => boolean,
  action: () => void,
) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const end = (error?: Error) => {
      window.clearTimeout(timer)
      for (const e of events) video.removeEventListener(e, check)
      video.removeEventListener('error', fail)
      signal.removeEventListener('abort', stop)
      if (error) reject(error)
      else resolve()
    }
    const check = () => {
      if (ready()) end()
    }
    const fail = () => end(new Error('badVideo'))
    const stop = () => end(new DOMException('Cancelled', 'AbortError'))
    const timer = window.setTimeout(fail, 15_000)
    video.addEventListener('error', fail)
    for (const e of events) video.addEventListener(e, check)
    signal.addEventListener('abort', stop, { once: true })
    try {
      action()
      check()
    } catch {
      fail()
    }
  })
}
async function usingVideo<T>(
  url: string,
  signal: AbortSignal,
  run: (v: HTMLVideoElement) => Promise<T>,
) {
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.preload = 'auto'
  try {
    await waitFor(
      video,
      ['loadedmetadata', 'durationchange'],
      signal,
      () => video.readyState >= 1,
      () => {
        video.src = url
        video.load()
      },
    )
    if (video.duration === Infinity) {
      // Some MediaRecorder WebMs omit the duration until the last packet is read.
      await waitFor(
        video,
        ['seeked', 'durationchange', 'timeupdate'],
        signal,
        () => Number.isFinite(video.duration),
        () => {
          video.currentTime = 1e8
        },
      )
    }
    if (!(video.duration > 0 && Number.isFinite(video.duration) && video.videoWidth))
      throw new Error('badVideo')
    return await run(video)
  } finally {
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
}

export const durationOf = (url: string, signal: AbortSignal) =>
  usingVideo(url, signal, async video => video.duration)
async function capture(video: HTMLVideoElement, time: number, signal: AbortSignal) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted()
    try {
      return { ...still(video, `${displayNumber(time)} s`), sampleTime: time }
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'emptyFrame' || attempt >= 3) throw error
      await new Promise(resolve => setTimeout(resolve, 35 * (attempt + 1)))
    }
  }
}
export function sampleVideo(
  url: string,
  start: number,
  end: number,
  count: Count,
  signal: AbortSignal,
  progress: (done: number) => void,
) {
  return usingVideo(url, signal, async video => {
    const frames: Frame[] = []
    for (const time of times(start, Math.min(end, video.duration), count)) {
      signal.throwIfAborted()
      await waitFor(
        video,
        ['seeked', 'loadeddata', 'canplay', 'timeupdate'],
        signal,
        () => !video.seeking && video.readyState >= 2,
        () => {
          if (video.currentTime !== time || video.seeking) video.currentTime = time
        },
      )
      frames.push(await capture(video, time, signal))
      progress(frames.length)
    }
    return frames
  })
}
