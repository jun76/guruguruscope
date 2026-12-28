import { useRef, useState, useEffect, type CSSProperties, type ReactNode } from 'react'
import {
  Check,
  Clapperboard,
  Download,
  ImagePlus,
  Images,
  Pause,
  Play,
  Sparkles,
  Undo2,
  WandSparkles,
  X,
} from 'lucide-react'
import { counts, maxVideoBytes, mm, modes, portraits, samples, sources } from '../core/model'
import { imageAccept, videoAccept } from '../core/media'
import { gifIndex, gifRenderer } from '../core/gif'
import { format, type Words } from '../i18n'
import type { Studio } from '../core/studio'

type Props = { studio: Studio; t: Words }
const icons = { examples: Sparkles, video: Clapperboard, images: Images }
function Title({ n, label, children }: { n: number; label: string; children?: ReactNode }) {
  return (
    <h2 id={'setup-' + n}>
      <span className="number" aria-hidden="true">
        {n}
      </span>
      {label}
      {children}
    </h2>
  )
}

function Crop({ studio: s, t }: Props) {
  return (
    <label className="check">
      <input
        id="crop"
        type="checkbox"
        checked={s.fit === 'cover'}
        disabled={s.busy}
        onChange={e => s.setFit(e.target.checked ? 'cover' : 'contain')}
      />
      {t.crop}
    </label>
  )
}

function TimeInput({
  id,
  time,
  duration,
  change,
}: {
  id: string
  time: number
  duration: number
  change: (n: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      id={id}
      type="number"
      min="0"
      step="any"
      max={Math.ceil(duration * 1000) / 1000}
      value={draft ?? Number(time.toFixed(3))}
      inputMode="decimal"
      onBlur={() => setDraft(null)}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      onChange={e => {
        setDraft(e.target.value)
        if (Number.isFinite(e.target.valueAsNumber)) change(e.target.valueAsNumber)
      }}
    />
  )
}

function useGifPreview({ clip, range, previewing, setPreviewing, setError }: Studio) {
  const gif = clip?.gif
  const canvas = useRef<HTMLCanvasElement>(null)
  const playhead = useRef<HTMLSpanElement>(null)
  const renderer = useRef<ReturnType<typeof gifRenderer> | null>(null)
  const cue = useRef(range[0])
  useEffect(() => {
    if (!gif) return
    const reader = gifRenderer(gif)
    renderer.current = reader
    return () => reader.close()
  }, [gif])
  useEffect(() => {
    const reader = renderer.current
    const surface = canvas.current
    if (!gif || !reader || !surface) return
    const [start, end] = range
    const abort = new AbortController()
    const { signal } = abort
    let raf = 0
    let began: number | undefined
    const tick = async () => {
      try {
        const elapsed = began === undefined ? 0 : (performance.now() - began) / 1000
        const time = previewing ? Math.min(start + elapsed, end) : cue.current
        // Stop on the last included picture, just before the end handle.
        const position = previewing && time >= end ? Math.max(start, end - 1e-7) : time
        const index = gifIndex(gif, position)
        if (surface.dataset.frame !== String(index + 1)) {
          const image = await reader.draw(index, signal)
          signal.throwIfAborted()
          const ctx = surface.getContext('2d')!
          ctx.clearRect(0, 0, surface.width, surface.height)
          ctx.imageSmoothingQuality = 'high'
          ctx.drawImage(image, 0, 0, surface.width, surface.height)
          surface.dataset.frame = String(index + 1)
        }
        if (playhead.current) {
          const fraction = time / gif.duration
          playhead.current.style.left = `calc(${100 * fraction}% - ${4 * fraction}px)`
        }
        if (previewing) {
          began ??= performance.now()
          cue.current = position
          if (time >= end) setPreviewing(false)
          else raf = requestAnimationFrame(tick)
        }
      } catch {
        if (!signal.aborted) {
          setPreviewing(false)
          setError('badGif')
        }
      }
    }
    void tick()
    return () => {
      abort.abort()
      cancelAnimationFrame(raf)
    }
  }, [gif, previewing, range, setPreviewing, setError])
  return { canvas, cue, playhead }
}

function VideoEditor({ studio: s, t }: Props) {
  const { video, previewing, setPreviewing } = s
  const { canvas, cue, playhead } = useGifPreview(s)
  const clip = s.clip
  const [start, end] = s.range
  useEffect(() => {
    if (!previewing || !video.current) return
    let id = 0
    const v = video.current
    const observe = () => {
      if (v.currentTime >= end) {
        v.pause()
        setPreviewing(false)
      } else id = requestAnimationFrame(observe)
    }
    id = requestAnimationFrame(observe)
    return () => cancelAnimationFrame(id)
  }, [previewing, end, video, setPreviewing])
  if (!clip) return null
  const gif = clip.gif
  const scale = gif ? 480 / Math.max(gif.width, gif.height) : 1
  const choose = (which: 0 | 1, n: number) => {
    if (!Number.isFinite(n)) return
    s.stopPreview()
    s.selectTime(which, n)
    const time = Math.min(clip.duration, Math.max(0, n))
    cue.current = which === 1 ? Math.max(0, time - 1e-7) : time
    if (video.current) video.current.currentTime = time
  }
  const playRange = () => {
    if (gif) {
      setPreviewing(!previewing)
      return
    }
    const v = video.current
    if (!v) return
    if (!v.paused) {
      v.pause()
      return
    }
    v.currentTime = start
    setPreviewing(true)
    v.play().catch(() => setPreviewing(false))
  }
  return (
    <div
      className="video-editor"
      data-duration={clip.duration}
      data-format={gif ? 'gif' : 'video'}
      data-gif-frames={gif?.frames.length}
    >
      <div className="clip">
        {gif ? (
          <canvas
            ref={canvas}
            id="gif-preview"
            role="img"
            aria-label={clip.name}
            width={Math.max(1, Math.round(gif.width * scale))}
            height={Math.max(1, Math.round(gif.height * scale))}
          />
        ) : (
          <video
            ref={video}
            key={clip.url}
            src={clip.url}
            controls
            muted
            playsInline
            preload="auto"
            aria-label={clip.name}
            onPause={() => setPreviewing(false)}
            onEnded={() => setPreviewing(false)}
          />
        )}
        <div>
          <span title={clip.name}>{clip.name}</span>
          {gif && <small className="gif-info">{format(t.gifFrames, gif.frames.length)}</small>}
          <button type="button" disabled={s.busy} onClick={() => s.videoInput.current?.click()}>
            {t.changeVideo}
          </button>
          <button
            type="button"
            className="play-range"
            id="play-selection"
            aria-pressed={previewing}
            disabled={s.busy || start >= end}
            onClick={playRange}
          >
            {previewing ? <Pause /> : <Play />}
            {previewing ? t.stopRange : t.playRange}
          </button>
        </div>
      </div>
      <fieldset className="points" disabled={s.busy}>
        <legend>{t.range}</legend>
        <div className="interval" aria-hidden="true">
          {start < end && (
            <div
              style={{
                left: (100 * start) / clip.duration + '%',
                width: (100 * (end - start)) / clip.duration + '%',
              }}
            >
              {Array.from({ length: s.count }, (_, i) => (
                <i key={i} />
              ))}
            </div>
          )}
          {gif && start < end && <span className="playhead" ref={playhead} />}
        </div>
        {([0, 1] as const).map(i => {
          const id = i ? 'end' : 'start'
          return (
            <div key={id} className="point">
              <label htmlFor={id}>{t[id]}</label>
              <input
                id={id + '-slider'}
                aria-label={t[id]}
                type="range"
                min={0}
                max={clip.duration}
                step={gif ? 0.01 : 'any'}
                value={s.range[i]}
                onChange={e => choose(i, e.target.valueAsNumber)}
                style={{ '--progress': (100 * s.range[i]) / clip.duration + '%' } as CSSProperties}
              />
              <TimeInput id={id} time={s.range[i]} duration={clip.duration} change={n => choose(i, n)} />
              <span>{t.seconds}</span>
            </div>
          )
        })}
      </fieldset>
      <Crop studio={s} t={t} />
      <button
        id="sample-video"
        className="make-frames"
        disabled={s.busy || s.range[0] >= s.range[1]}
        onClick={() => void s.extract()}
      >
        <Clapperboard />
        {format(t.makeFrames, s.count)}
      </button>
    </div>
  )
}

function Upload({ studio: s, t }: Props) {
  const [over, setOver] = useState(false)
  const images = s.source === 'images'
  useEffect(() => {
    const input = s.imageInput.current
    const reset = () => s.setReplacement(null)
    input?.addEventListener('cancel', reset)
    return () => input?.removeEventListener('cancel', reset)
  }, [s.imageInput, s.setReplacement])
  const n = s.frames.length
  const more = s.count - n
  const prompt = n === 0 ? t.chooseImages : t.addImages
  const ready = images && n > 0 && more <= 0
  return (
    <div
      className={'uploads' + (over ? ' dragging' : '')}
      onDragOver={e => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={e => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false)
      }}
      onDrop={e => {
        e.preventDefault()
        setOver(false)
        if (s.busy) return
        if (images) void s.addPictures([...e.dataTransfer.files])
        else if (e.dataTransfer.files[0]) void s.addClip(e.dataTransfer.files[0])
      }}
    >
      {images ? (
        <input
          ref={s.imageInput}
          className="sr-only"
          tabIndex={-1}
          id="image-files"
          type="file"
          name="images"
          data-needed={s.replacement === null ? Math.max(more, 0) : 1}
          aria-label={prompt}
          accept={imageAccept}
          multiple={s.replacement === null}
          disabled={s.busy}
          onChange={e => {
            void s.addPictures([...(e.target.files ?? [])], s.replacement)
            e.target.value = ''
            s.setReplacement(null)
          }}
        />
      ) : (
        <input
          ref={s.videoInput}
          className="sr-only"
          tabIndex={-1}
          id="video-file"
          type="file"
          name="video"
          data-max-bytes={maxVideoBytes}
          aria-label={t.chooseVideo}
          accept={videoAccept}
          disabled={s.busy}
          onChange={e => {
            const file = e.target.files?.[0]
            if (file) void s.addClip(file)
            e.target.value = ''
          }}
        />
      )}
      {images && ready ? (
        <div className="loaded">
          <div className={'uploaded' + (more < 0 ? ' extra' : '')}>
            <strong>
              {n} / {s.count}
            </strong>
            {more < 0 ? format(t.extra, -more) : t.allSet}
          </div>
          <div className="image-grid">
            {s.frames.map((frame, i) => (
              <button
                key={i}
                title={frame.name}
                disabled={s.busy}
                onClick={() => s.removeImage(i)}
                aria-label={t.remove + ' ' + frame.name}
              >
                <img src={frame.uri} alt="" />
                <X />
              </button>
            ))}
          </div>
        </div>
      ) : !images && s.clip ? (
        <VideoEditor key={s.clip.id} studio={s} t={t} />
      ) : (
        <button
          id={images ? 'choose-images' : 'choose-video'}
          type="button"
          className="drop"
          disabled={s.busy}
          onClick={() => (images ? s.pickImage() : s.videoInput.current?.click())}
        >
          {images ? <ImagePlus /> : <Clapperboard />}
          <b>{images ? prompt : t.chooseVideo}</b>
          <span>{images ? (n ? format(t.left, more) : format(t.required, s.count)) : t.limit}</span>
        </button>
      )}
      {images && n === 0 && (
        <div className="extra-note">
          {t.imageTypes}
          <br />
          {t.fileOrder}
        </div>
      )}
      {images && (n > 0 || s.backup) && (
        <div className="file-actions">
          {n > 0 && <Crop studio={s} t={t} />}
          {!!s.backup && (
            <button id="undo" disabled={s.busy} className="clear-files" onClick={s.undo}>
              <Undo2 />
              {t.undo}
            </button>
          )}
          {n > 0 && (
            <button disabled={s.busy} className="clear-files" onClick={s.clearImages}>
              {t.clear}
            </button>
          )}
        </div>
      )}
      {s.busy && (
        <div role="status" className="import-status">
          {t.working} {s.progress} / {s.count}
          <button onClick={s.cancel}>{t.cancel}</button>
        </div>
      )}
      {s.error && (
        <p role="alert" data-error={s.error} className="issue">
          {format(t[s.error], s.replacement === null ? s.count : 1)}
        </p>
      )}
      {s.ready && !s.error && (
        <div className="success">
          <span role="status" className="sr-only">
            {t.ready}
          </span>
          <button id="show-animation" onClick={s.showAnimation}>
            <Play fill="currentColor" />
            {t.show}
          </button>
        </div>
      )}
      <small className="privacy">{t.private}</small>
    </div>
  )
}

export function Settings({ studio: s, t, onPrint }: Props & { onPrint: () => void }) {
  return (
    <aside id="setup" className="ticket" aria-label={t.setup} inert={s.player.wide}>
      <div className="step" role="group" aria-labelledby="setup-1">
        <Title n={1} label={t.chooseType} />
        <div className="modes">
          {modes.map(mode => (
            <button
              id={'mode-' + mode}
              key={mode}
              data-mode={mode}
              className="pick"
              aria-pressed={s.mode === mode}
              onClick={() => s.changeMode(mode)}
            >
              <img src={'/art/' + mode + '.webp'} alt="" />
              <span>{t[mode]}</span>
              {s.mode === mode && <Check className="picked" />}
            </button>
          ))}
        </div>
      </div>
      <div className="step" role="group" aria-labelledby="setup-2">
        <Title n={2} label={t.frameCount}>
          <span className="diameter">
            {t.diameter} <b>{mm.diameter[s.count] / 10}</b> cm
          </span>
        </Title>
        <div className="counts">
          {counts.map(n => (
            <button
              id={'count-' + n}
              data-count={n}
              aria-pressed={n === s.count}
              key={n}
              onClick={() => s.changeCount(n)}
            >
              {n}
            </button>
          ))}
        </div>
      </div>
      <div className="step last" role="group" aria-labelledby="setup-3">
        <Title n={3} label={t.chooseArt} />
        <div className="sources">
          {sources.map(source => {
            const Icon = icons[source]
            return (
              <button
                id={'source-' + source}
                key={source}
                data-source={source}
                aria-pressed={s.source === source}
                onClick={() => s.changeSource(source)}
              >
                <Icon />
                {t[source]}
                {source === 'video' && <span className="gif-tag">GIF</span>}
              </button>
            )
          })}
        </div>
        {s.source === 'examples' ? (
          <div className="examples">
            {samples.map((name, i) => (
              <button
                id={'sample-' + name}
                key={name}
                className={'pick ' + name}
                aria-pressed={name === s.sample}
                onClick={() => s.chooseSample(name)}
              >
                <img src={portraits[i]} alt="" />
                <span>{t[name]}</span>
                {name === s.sample && <Check className="picked" />}
              </button>
            ))}
          </div>
        ) : (
          <Upload key={s.source} studio={s} t={t} />
        )}
      </div>
      <button id="open-print" className="primary" disabled={!s.ready} onClick={onPrint}>
        <Download />
        {t.printButton}
      </button>
    </aside>
  )
}

export function AiButton({ t, open }: { t: Words; open: () => void }) {
  return (
    <button className="mini-link" id="ai-guide" aria-label={t.ai} title={t.ai} onClick={open}>
      <WandSparkles />
      <span>{t.ai}</span>
    </button>
  )
}
