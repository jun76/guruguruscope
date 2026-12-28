// Index one pass through a GIF. Frames are often just small patches. Keep
// their compressed bytes, not a full RGBA picture for every moment of a loop.
type Patch = {
  x: number
  y: number
  width: number
  height: number
  start: number
  end: number
  until: number // exclusive end, in hundredths of a second
  disposal: number
  transparent: number | null
}
export type Gif = {
  bytes: Uint8Array<ArrayBuffer>
  width: number
  height: number
  headerEnd: number
  frames: Patch[]
  duration: number
}

export function isGif(file: Pick<File, 'type' | 'name'>) {
  return file.type === 'image/gif' || /\.gif$/i.test(file.name)
}

export function parseGif(buffer: ArrayBuffer): Gif {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const word = (i: number) => view.getUint16(i, true)
  const palette = (flags: number) => (flags & 128 ? 6 << (flags & 7) : 0)
  if (bytes.length < 13 || !/^GIF8[79]a$/.test(String.fromCharCode(...bytes.subarray(0, 6))))
    throw new Error('badGif')
  const width = word(6),
    height = word(8)
  if (!width || !height) throw new Error('badGif')
  const headerEnd = 13 + palette(bytes[10])
  let pos = headerEnd
  const skipBlocks = () => {
    while (pos < bytes.length) {
      const size = bytes[pos++]
      if (size === 0) return
      pos += size
    }
    throw new Error('badGif')
  }
  const frames: Patch[] = []
  let until = 0,
    delay = 0,
    disposal = 0
  let transparent: number | null = null
  while (pos < bytes.length) {
    const marker = bytes[pos++]
    if (marker === 0x3b) break
    if (marker === 0x21) {
      const label = bytes[pos++]
      if (label === 0xf9) {
        if (bytes[pos] !== 4 || bytes[pos + 5] !== 0) throw new Error('badGif')
        const flags = bytes[pos + 1]
        disposal = (flags >> 2) & 7
        delay = word(pos + 2)
        transparent = flags & 1 ? bytes[pos + 4] : null
      }
      skipBlocks()
      continue
    }
    if (marker !== 0x2c || pos + 9 >= bytes.length) throw new Error('badGif')
    const x = word(pos),
      y = word(pos + 2),
      w = word(pos + 4),
      h = word(pos + 6)
    // Bound a single native decode even if a tiny file declares a huge bitmap.
    if (!w || !h || x >= width || y >= height || w * h > 16_777_216) throw new Error('badGif')
    const start = pos + 4
    const colors = palette(bytes[pos + 8])
    if (!colors && headerEnd === 13) throw new Error('badGif')
    pos += 9 + colors
    if (bytes[pos] < 1 || bytes[pos] > 8 || !bytes[pos + 1]) throw new Error('badGif')
    pos++
    skipBlocks()
    // Keep positive delays exact, even in a high-frame-rate GIF. Use
    // 100 ms when the author supplied no display time.
    until += delay || 10
    frames.push({ x, y, width: w, height: h, start, end: pos, until, disposal, transparent })
    delay = disposal = 0
    transparent = null
  }
  if (!frames.length) throw new Error('badGif')
  return { bytes, width, height, headerEnd, frames, duration: until / 100 }
}

export function gifIndex(gif: Gif, seconds: number) {
  const tick = seconds * 100 + 1e-8
  let left = 0,
    right = gif.frames.length - 1
  while (left < right) {
    const mid = (left + right) >>> 1
    if (gif.frames[mid].until <= tick) left = mid + 1
    else right = mid
  }
  return left
}

// Present one patch to the browser as a still GIF, with its own dimensions
// and origin. Native decoding handles LZW, local palettes and interlacing,
// including in browsers without WebCodecs ImageDecoder.
export function gifPatch(gif: Gif, patch: Patch) {
  const header = gif.bytes.slice(0, gif.headerEnd)
  header.set(gif.bytes.subarray(patch.start, patch.start + 4), 6)
  const alpha = patch.transparent
  const control = alpha === null ? [] : [0x21, 0xf9, 4, 1, 0, 0, alpha, 0]
  return new Blob(
    [
      header,
      new Uint8Array([...control, 0x2c, 0, 0, 0, 0]),
      gif.bytes.subarray(patch.start, patch.end),
      new Uint8Array([0x3b]),
    ],
    { type: 'image/gif' },
  )
}

// Each preview / export has its own cursor. Only the current composite and
// at most one restore rectangle are live, regardless of the loop length.
export function gifRenderer(gif: Gif) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 2048 / Math.max(gif.width, gif.height))
  canvas.width = Math.max(1, Math.round(gif.width * scale))
  canvas.height = Math.max(1, Math.round(gif.height * scale))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  let cursor = -1
  let restore: ImageData | null = null
  function rect(p: Patch): [number, number, number, number] {
    const x = Math.round(p.x * scale),
      y = Math.round(p.y * scale)
    return [x, y, Math.round((p.x + p.width) * scale) - x, Math.round((p.y + p.height) * scale) - y]
  }
  const full = (p: Patch) => !p.x && !p.y && p.width === gif.width && p.height === gif.height
  async function draw(index: number, signal: AbortSignal) {
    signal.throwIfAborted()
    if (index === cursor) return canvas
    // Find the nearest independent picture, or reuse the existing composite.
    let first = index
    while (first > 0 && first !== cursor + 1) {
      const f = gif.frames[first],
        prev = gif.frames[first - 1]
      if (full(f) && f.transparent === null && f.disposal !== 3) break
      if (prev.disposal === 2 && full(prev)) break
      first--
    }
    let next = first
    for (let i = first; i <= index; i++) {
      const patch = gif.frames[i]
      // A skipped restore-to-background/previous patch leaves no pixels
      // of its own on the next picture.
      if (i !== index && (patch.disposal === 2 || patch.disposal === 3)) continue
      const bitmap = await createImageBitmap(gifPatch(gif, patch))
      try {
        // Don't mutate the last completed frame until decoding succeeds.
        // A slider drag can cancel this seek while the bitmap is in flight.
        signal.throwIfAborted()
        const prev = gif.frames[cursor]
        if (next !== cursor + 1) ctx.clearRect(0, 0, canvas.width, canvas.height)
        else if (prev?.disposal === 2) ctx.clearRect(...rect(prev))
        else if (restore) {
          const [x, y] = rect(prev)
          ctx.putImageData(restore, x, y)
        }
        restore = null
        for (; next < i; next++) {
          const skipped = gif.frames[next]
          if (skipped.disposal === 2) ctx.clearRect(...rect(skipped))
        }
        const [x, y, w, h] = rect(patch)
        if (w && h) {
          if (patch.disposal === 3) restore = ctx.getImageData(x, y, w, h)
          ctx.drawImage(bitmap, x, y, w, h)
        }
        cursor = i
        next = i + 1
      } finally {
        bitmap.close()
      }
    }
    return canvas
  }
  return {
    draw,
    close() {
      restore = null
      canvas.width = canvas.height = 1
    },
  }
}
