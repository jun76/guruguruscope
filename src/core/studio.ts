import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { effect } from './audio'
import {
  type Count,
  type Fit,
  type Frame,
  type Mode,
  type Sample,
  type Source,
  example,
  initialOptions,
  reorder,
} from './model'
import { usePlayer } from './player'
import { type Gif, isGif } from './gif'
import { durationOf, openGif, readPictures, sampleGif, sampleVideo, validateVideo } from './media'

type Clip = { name: string; duration: number; id: number } & (
  { gif: Gif; url?: undefined } | { url: string; gif?: undefined }
)
type Issue = 'badImage' | 'badVideo' | 'badGif' | 'stillGif' | 'tooLarge' | 'tooMany' | 'badRange'
type FrameBank = { examples: Frame[] | null; images: Frame[]; video: Frame[] }
const initial = initialOptions(window.location.search)

export function useStudio() {
  const [mode, setMode] = useState<Mode>(initial.mode)
  const [count, setCount] = useState<Count>(initial.count)
  const [requestedCount, changeCount] = useState<Count | null>(null)
  const [retainedCount, setRetainedCount] = useState<Count | null>(null)
  const [source, setSource] = useState<Source>(initial.source)
  const [sample, setSample] = useState<Sample>(initial.sample)
  const [bank, setBank] = useState<FrameBank>(() => ({
    examples: null,
    images: [],
    video: [],
  }))
  const [fit, setFit] = useState<Fit>('contain')
  const [editing, setEditing] = useState(false)
  const [clip, setClip] = useState<Clip | null>(null)
  const clipId = useRef(0)
  const video = useRef<HTMLVideoElement>(null)
  const [previewing, setPreviewing] = useState(false)
  const [range, setRange] = useState<[number, number]>([0, 0])
  const [error, setError] = useState<Issue | null>(null)
  const [progress, setProgress] = useState<number | null>(null)
  const [replacement, setReplacement] = useState<number | null>(null)
  const [backup, setBackup] = useState<Frame[] | null>(null)
  const job = useRef<AbortController | null>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const videoInput = useRef<HTMLInputElement>(null)
  // Derive the stock loop from both selections in one render. An agent can
  // click count and sample within a single batch. Only user edits override it.
  const loop = useMemo(() => example(sample, count), [sample, count])
  const frames = bank[source] ?? loop
  const busy = progress !== null
  const ready = frames.length === count && !busy
  // While a replacement loop is being prepared, keep spinning the complete
  // original. Only a matching set can be printed or saved.
  const rotorCount = retainedCount ?? count
  const positions = Math.max(count, frames.length)
  const player = usePlayer(retainedCount ?? positions, ready || retainedCount !== null)
  const artworkFit = source === 'examples' ? 'contain' : fit
  useEffect(
    () => () => {
      job.current?.abort()
    },
    [],
  )
  useEffect(
    () => () => {
      if (clip?.url) URL.revokeObjectURL(clip.url)
    },
    [clip],
  )
  function stopPreview() {
    video.current?.pause()
    setPreviewing(false)
  }
  useEffect(() => {
    if (player.playing) stopPreview()
  }, [player.playing])
  function setFrames(items: Frame[]) {
    setBank(prev => ({ ...prev, [source]: items }))
  }
  function cancel() {
    stopPreview()
    job.current?.abort()
    job.current = null
    if (retainedCount !== null && source === 'video') setCount(retainedCount)
    setRetainedCount(null)
    setProgress(null)
    setError(null)
    setReplacement(null)
  }
  function reset(keepView = false) {
    cancel()
    setEditing(false)
    player.goTo(0)
    if (!keepView) player.setPeeking(false)
  }
  function changeMode(m: Mode) {
    setMode(m)
    player.setTurned(false)
    effect('pop')
  }
  // A browser agent can start playback and click several sizes in one batch.
  // Apply just the final choice with the latest playback state, before paint.
  useLayoutEffect(() => {
    if (requestedCount === null) return
    const n = requestedCount
    changeCount(null)
    if (n === count) return
    const live = player.playing
    if (live) cancel()
    else reset(source === 'examples')
    setEditing(!live && source === 'images' && frames.length > n)
    setCount(n)
    setBackup(null)
    setBank(prev => ({
      ...prev,
      examples: null,
      video: live && source === 'video' ? prev.video : [],
    }))
    if (live && source !== 'examples' && n !== rotorCount) {
      setRetainedCount(rotorCount)
      if (source === 'video') void extract(n)
    }
    effect('pop')
  }, [requestedCount])
  function changeSource(s: Source) {
    if (source === s) return
    reset()
    setSource(s)
    if (s === 'images' && bank.images.length > count) setEditing(true)
    effect('pop')
  }
  function chooseSample(name: Sample) {
    reset(true)
    setSample(name)
    setBank(prev => ({ ...prev, examples: null }))
    showAnimation()
  }
  function showAnimation() {
    const stage = document.getElementById('simulator')
    if (stage && stage.getBoundingClientRect().top < 0) {
      stage.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      })
    }
    player.play()
  }
  function startJob(keepPlaying = false) {
    if (!keepPlaying) reset(true)
    const abort = new AbortController()
    job.current = abort
    setProgress(0)
    return abort.signal
  }
  async function addPictures(files: File[], index: number | null = null) {
    if (!files.length || busy) return
    // A single animated GIF dropped on an empty picture tray is a clip.
    // Batches, appends and replacements still use one picture per file.
    if (!frames.length && index === null && files.length === 1 && isGif(files[0]))
      return addClip(files[0], true)
    const capacity = index === null ? count - frames.length : 1
    if (files.length > capacity) {
      setError('tooMany')
      return
    }
    const signal = startJob()
    try {
      const added = await readPictures(files, signal, setProgress)
      if (signal.aborted) return
      const next = frames.slice()
      next.splice(index ?? frames.length, index === null ? 0 : 1, ...added)
      setBackup(index !== null ? frames : null)
      setFrames(next)
      if (index !== null) {
        setEditing(true)
        player.goTo(index)
      }
      effect(next.length === count ? 'ding' : 'pop')
    } catch {
      if (!signal.aborted) setError('badImage')
    } finally {
      if (!signal.aborted) setProgress(null)
    }
  }
  function pickImage(index: number | null = null) {
    setReplacement(index)
    if (imageInput.current) {
      imageInput.current.multiple = index === null
      imageInput.current.click()
    }
  }
  async function addClip(file: File, fromPictures = false) {
    const issue = validateVideo(file)
    if (issue) {
      setError(issue)
      return
    }
    const signal = startJob()
    let url: string | undefined
    try {
      const identity = { id: ++clipId.current, name: file.name }
      let next: Clip
      if (isGif(file)) {
        const gif = await openGif(file, signal)
        if (gif.frames.length === 1) {
          if (!fromPictures) {
            setError('stillGif')
            return
          }
          const stills = await readPictures([file], signal, setProgress)
          if (signal.aborted) return
          setFrames(stills)
          setBackup(null)
          effect('pop')
          return
        }
        next = { ...identity, gif, duration: gif.duration }
      } else {
        url = URL.createObjectURL(file)
        const duration = await durationOf(url, signal)
        if (signal.aborted) return
        next = { ...identity, url, duration }
        url = undefined // owned by the installed clip
      }
      setSource('video')
      setClip(next)
      setRange([0, next.duration])
      setBank(prev => ({ ...prev, video: [] }))
      effect('pop')
    } catch {
      if (!signal.aborted) setError(isGif(file) ? 'badGif' : 'badVideo')
    } finally {
      if (url) URL.revokeObjectURL(url)
      if (!signal.aborted) setProgress(null)
    }
  }
  function selectTime(which: 0 | 1, value: number) {
    if (!clip || !Number.isFinite(value)) return
    const point = Math.max(0, Math.min(value, clip.duration))
    setRange(previous => (which === 0 ? [point, previous[1]] : [previous[0], point]))
    if (frames.length) {
      player.goTo(0)
      setFrames([])
      setEditing(false)
    }
    setError(null)
  }
  async function extract(target = count) {
    const resizing = target !== count
    if (!clip || (busy && !resizing) || range[0] >= range[1]) return
    const signal = startJob(resizing)
    try {
      const captured = clip.gif
        ? await sampleGif(clip.gif, range[0], range[1], target, signal, setProgress)
        : await sampleVideo(clip.url, range[0], range[1], target, signal, setProgress)
      if (signal.aborted) return
      setFrames(captured)
      if (!resizing) effect('ding')
    } catch {
      if (!signal.aborted) {
        if (resizing) setCount(rotorCount)
        setError(clip.gif ? 'badGif' : 'badVideo')
      }
    } finally {
      if (!signal.aborted) {
        setRetainedCount(null)
        setProgress(null)
      }
    }
  }
  function moveFrame(from: number, to: number) {
    if (to < 0 || to >= frames.length || from < 0 || from >= frames.length) return
    if (source === 'images') setBackup(frames)
    setFrames(reorder(frames, from, to))
    player.goTo(to)
    effect('pop')
  }
  function removeImage(index: number) {
    setRetainedCount(null)
    setBackup(frames)
    const next = frames.filter((_, i) => i !== index)
    setFrames(next)
    player.goTo(Math.max(0, Math.min(index, next.length - 1)))
    setError(null)
    if (!next.length) setEditing(false)
    effect('pop')
  }
  function clearImages() {
    reset()
    setBackup(frames)
    setFrames([])
    effect('pop')
  }
  function undo() {
    if (!backup || source !== 'images') return
    reset()
    setFrames(backup)
    setBackup(null)
    effect('pop')
  }
  return {
    mode,
    count,
    rotorCount,
    source,
    sample,
    frames,
    positions,
    ready,
    clip,
    video,
    previewing,
    setPreviewing,
    stopPreview,
    setError,
    range,
    fit: artworkFit,
    setFit,
    player,
    error: error ?? (source === 'video' && clip && range[0] >= range[1] ? ('badRange' as const) : null),
    busy,
    progress,
    editing,
    setEditing,
    changeMode,
    changeCount,
    changeSource,
    chooseSample,
    cancel,
    addPictures,
    pickImage,
    addClip,
    selectTime,
    extract,
    moveFrame,
    removeImage,
    clearImages,
    imageInput,
    videoInput,
    replacement,
    setReplacement,
    showAnimation,
    undo,
    backup,
  }
}
export type Studio = ReturnType<typeof useStudio>
