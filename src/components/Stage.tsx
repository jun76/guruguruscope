import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import {
  Box,
  ChevronLeft,
  ChevronRight,
  Expand,
  Eye,
  Gauge,
  MoveHorizontal,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Rotate3D,
  X,
  ZoomIn,
  ZoomOut,
  ScanLine,
  Images,
} from 'lucide-react'
import type { Studio } from '../core/studio'
import type { Player } from '../core/player'
import { paint, type Surface } from '../art/surface'
import { drawPaper } from '../art/paperRenderer'
import { drawSight, dropSight } from '../art/eyeCanvas'
import { eyeCamera, trace } from '../art/optics'
import { mirrorPose, panoramic, project, reflect, sightFade } from '../art/mirrorPose'
import { effect } from '../core/audio'
import type { Words } from '../i18n'

type Props = { studio: Studio; t: Words }
type Renderer = ReturnType<typeof import('../art/renderer').createTheater>

function Toy({ studio: s, t }: Props) {
  const flat = useRef<HTMLCanvasElement>(null)
  const model = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<Renderer | null>(null)
  const initializing = useRef<Promise<Renderer | null> | null>(null)
  const paper = useRef<Surface | null>(null)
  const loaded = useRef<Surface | null>(null)
  const angle = useRef(0)
  const [failed, setFailed] = useState(false)
  const [painting, setPainting] = useState(true)
  const { turned, phaseAt, draw, peeking, optics, zoom, slow, playing } = s.player
  const tilted = s.mode === 'drum' && turned
  const picture = peeking && optics === 'picture'
  const travel = useRef(0)
  const instant = useRef(0)
  const mirror = useRef(0)
  const showMirror = s.mode === 'disc' && (turned || peeking)
  const moving = useRef(false)
  const [travelling, setTravelling] = useState(false)
  const [tilting, setTilting] = useState(false)
  const optical = useRef({ picture, zoom, slow, playing })
  const redraw = useRef<(() => void) | null>(null)
  // Pausing can change the exposure without changing the rotor angle.
  useLayoutEffect(() => {
    optical.current = { picture, zoom, slow, playing }
    redraw.current?.()
  }, [picture, zoom, slow, playing])
  useEffect(() => {
    const start = travel.current,
      from = instant.current,
      setup = mirror.current
    const target = peeking ? 1 : 0,
      to = slow ? 1 : 0,
      end = showMirror ? 1 : 0
    if (start === target && from === to && setup === end) {
      setTravelling(false)
      return
    }
    const disc = s.mode === 'disc'
    const time = performance.now()
    // Turn the print towards the mirror, then move in with one uninterrupted
    // dolly. Neither the camera nor the optics ever align the wheel to a frame.
    const turn = disc ? Math.abs(end - setup) * (end ? 900 : 640) : 0
    const zoomTime = Math.abs(target - start) * (target ? (disc ? 1120 : 920) : disc ? 730 : 580)
    const duration = Math.max(turn + zoomTime, from !== to ? 420 : 0)
    const ease = (dt: number, span: number) => {
      const t = span ? Math.max(0, Math.min(1, dt / span)) : 1
      return t * t * (3 - 2 * t)
    }
    let id = 0
    moving.current = true
    setTravelling(true)
    function move(now: number) {
      const dt = now - time
      const last = dt >= duration
      mirror.current = last ? end : setup + (end - setup) * ease(dt - (end ? 0 : zoomTime), turn)
      travel.current = last
        ? target
        : start + (target - start) * ease(dt - (target ? turn : 0), zoomTime)
      instant.current = last ? to : from + (to - from) * ease(dt, 420)
      redraw.current?.()
      if (!last) id = requestAnimationFrame(move)
      else {
        moving.current = false
        setTravelling(false)
      }
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) move(time + duration + 1)
    else id = requestAnimationFrame(move)
    return () => {
      moving.current = false
      cancelAnimationFrame(id)
    }
  }, [peeking, slow, showMirror, s.mode])
  useEffect(() => {
    let active = true
    const front = model.current!,
      back = flat.current!
    let visible = true
    let contextLost = false
    let last = NaN
    let lastAngle = NaN
    const repaint = () => {
      if (!active || !visible || !paper.current || optical.current.picture) return
      const position = phaseAt(paper.current.count)
      if (position === last && angle.current === lastAngle) return
      last = position
      lastAngle = angle.current
      const view = {
        ...optical.current,
        travel: travel.current,
        instant: instant.current,
        mirror: mirror.current,
      }
      if (!contextLost && renderer.current && loaded.current === paper.current) {
        try {
          if (renderer.current.draw(position, angle.current, view) !== false) {
            if (back.style.visibility === 'visible') dropSight(back)
            front.style.visibility = 'visible'
            back.style.visibility = 'hidden'
            return
          }
        } catch {
          loaded.current = null
        }
      }
      const fade =
        paper.current.mode === 'disc' ? sightFade(travel.current) : Number(travel.current >= 0.5)
      if (fade < 1) drawPaper(back, paper.current, position, angle.current, view)
      if (fade > 0) drawSight(back, paper.current, position, view, fade)
      else dropSight(back)
      front.style.visibility = 'hidden'
      back.style.visibility = 'visible'
    }
    // The camera tween and the rotor share a frame. Only one of them needs
    // to submit a draw call while both are moving.
    draw.current = () => {
      if (!moving.current) repaint()
    }
    const refresh = () => {
      last = NaN
      repaint()
    }
    redraw.current = refresh
    const observer = new ResizeObserver(() => {
      const h = front.clientHeight
      front.parentElement!.toggleAttribute('data-panorama', panoramic(front.clientWidth / h, h))
      refresh()
    })
    observer.observe(front)
    // On phones the whole stage may be above the editor. Keep time for the
    // film strip, but don't spend GPU frames drawing an off-screen toy.
    const visibility =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver(
            ([entry]) => {
              visible = entry.isIntersecting
              if (visible) refresh()
            },
            { rootMargin: '64px' },
          )
    visibility?.observe(front)
    const lost = (e: Event) => {
      e.preventDefault()
      contextLost = true
      loaded.current = null
      refresh()
    }
    const restored = () => {
      // Three also listens for restoration. Let it rebuild GPU resources before
      // applying the currently selected texture, which may have changed.
      requestAnimationFrame(() => {
        if (!active) return
        contextLost = false
        if (renderer.current && paper.current) void install(renderer.current, paper.current)
      })
    }
    front.addEventListener('webglcontextlost', lost)
    front.addEventListener('webglcontextrestored', restored)
    async function install(view: Renderer, texture: Surface) {
      try {
        const ok = await view.setSurface(texture)
        if (ok && active && paper.current === texture) {
          loaded.current = texture
          refresh()
        }
      } catch {
        if (active && paper.current === texture) {
          loaded.current = null
          refresh()
        }
      }
    }
    initializing.current = import('../art/renderer')
      .then(({ createTheater }) => {
        if (!active) return null
        renderer.current = createTheater(front)
        return renderer.current
      })
      .catch(() => null)
    return () => {
      active = false
      observer.disconnect()
      visibility?.disconnect()
      front.removeEventListener('webglcontextlost', lost)
      front.removeEventListener('webglcontextrestored', restored)
      draw.current = null
      redraw.current = null
    }
  }, [phaseAt, draw])

  useEffect(
    () => () => {
      renderer.current?.dispose()
      renderer.current = null
    },
    [],
  )
  useEffect(() => {
    let active = true
    setFailed(false)
    setPainting(true)
    // The drawing and the 3D engine can load in parallel. Publish one frame
    // only after we know which renderer can present that exact surface.
    void Promise.all([paint(s.mode, s.rotorCount, s.frames, s.fit), initializing.current])
      .then(async ([texture, view]) => {
        if (!active) return
        const installed = view && (await view.setSurface(texture, () => active).catch(() => false))
        if (!active) return
        paper.current = texture
        loaded.current = installed ? texture : null
        redraw.current?.()
        setPainting(false)
      })
      .catch(() => {
        if (active) {
          paper.current = loaded.current = null
          model.current!.style.visibility = flat.current!.style.visibility = 'hidden'
          setFailed(true)
          setPainting(false)
        }
      })
    return () => {
      active = false
    }
  }, [s.rotorCount, s.frames, s.fit, s.mode, draw])
  useEffect(() => {
    const start = angle.current,
      target = tilted ? 1 : 0
    if (start === target) {
      setTilting(false)
      return
    }
    setTilting(true)
    const time = performance.now()
    let id = 0
    function tick(now: number) {
      const t = Math.min(1, Math.max(0, (now - time) / 460))
      angle.current = start + (target - start) * t * t * (3 - 2 * t)
      draw.current?.()
      if (t < 1) id = requestAnimationFrame(tick)
      else setTilting(false)
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) tick(time + 500)
    else id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [tilted, draw])

  return (
    <div
      className="theater"
      aria-busy={painting}
      data-camera={travelling || tilting ? 'moving' : 'ready'}
    >
      {((!painting && !failed) || paper.current) && <div className="floor-shadow" />}
      <canvas ref={flat} aria-hidden="true" data-layer="paper" />
      <canvas ref={model} aria-hidden="true" data-layer="model" />
      {failed && (
        <span role="alert" className="stage-notice">
          {t.reportError}
        </span>
      )}
      {painting && !paper.current && <span className="stage-notice">{t.loading}</span>}
    </div>
  )
}

function useSpinGesture(s: Studio) {
  const drag = useRef<{
    x: number
    y: number
    cx: number
    cy: number
    angle: number
    circular: boolean
    squash: number
    w: number
    h: number
    time: number
    v: number
    moved: boolean
    wasPlaying: boolean
  } | null>(null)
  const p = s.player
  const zone = useRef<HTMLDivElement>(null)
  const { ready, wheel } = p
  useEffect(() => {
    const area = zone.current!
    if (!ready) return
    function turn(event: WheelEvent) {
      // Leave browser zoom, scroll outside the toy, and native controls alone.
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        drag.current ||
        !event.cancelable ||
        document.querySelector('dialog[open]')
      )
        return
      const mode = event.deltaMode
      const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX
      if (!Number.isFinite(delta) || !delta) return
      event.preventDefault()
      const steps =
        mode === WheelEvent.DOM_DELTA_LINE
          ? delta / 3
          : mode === WheelEvent.DOM_DELTA_PAGE
            ? Math.sign(delta) * 3
            : delta / (Math.abs(delta) === 120 ? 120 : 100)
      wheel(steps)
    }
    area.addEventListener('wheel', turn, { passive: false })
    return () => area.removeEventListener('wheel', turn)
  }, [ready, wheel])
  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!p.ready || !e.isPrimary || e.button !== 0 || drag.current) return
    const r = e.currentTarget.getBoundingClientRect()
    let cx = r.left + r.width / 2,
      cy = r.top + r.height * (p.peeking ? 0.5 : 0.425)
    let circular = s.mode === 'disc' && !p.peeking
    let squash = 1
    if (circular && p.turned) {
      // A grab can start on either the back or the image. Near a hub,
      // where angles are unstable, use a horizontal scrub instead.
      circular = false
      const stage = e.currentTarget.parentElement!.querySelector('.theater')!.getBoundingClientRect()
      const pose = mirrorPose(
        s.rotorCount,
        stage.width / stage.height,
        {
          mirror: 1,
          travel: 0,
          zoom: p.zoom,
          instant: 0,
          slow: false,
        },
        stage.height,
      )
      const k = stage.height / (2 * pose.size)
      const virtual = reflect(pose, 0, 0, -0.02)
      for (const [point, ratio] of [
        [project(pose, 0, 0, 0.02), Math.cos(pose.yaw)],
        [project(pose, virtual.x, virtual.y, virtual.z), 1],
      ] as const) {
        const x = stage.left + stage.width / 2 + point.x * k
        const y = stage.top + stage.height / 2 + point.y * k
        const radius = Math.hypot((e.clientX - x) / ratio, e.clientY - y) / (k * point.scale)
        if (radius > 1.1) continue
        cx = x
        cy = y
        squash = ratio
        circular = radius > 0.27
        break
      }
    }
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      cx,
      cy,
      w: r.width,
      h: r.height,
      angle: Math.atan2(e.clientY - cy, (e.clientX - cx) / squash),
      circular,
      squash,
      time: e.timeStamp,
      v: 0,
      moved: false,
      wasPlaying: p.playing,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    p.halt()
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || !e.isPrimary) return
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 4) return
    const a = Math.atan2(e.clientY - d.cy, (e.clientX - d.cx) / d.squash)
    const delta = a - d.angle
    let units = d.circular
      ? (Math.atan2(Math.sin(delta), Math.cos(delta)) * s.rotorCount) / (2 * Math.PI)
      : ((e.clientX - d.x) / d.w) * s.rotorCount * 0.53
    if (p.slow) {
      const cam = eyeCamera(s.mode, s.rotorCount, d.w / d.h, p.zoom, true)
      const at = (x: number, y: number) => trace(cam, (x - d.cx) / d.w, (y - d.cy) / d.h).opening
      units = at(e.clientX, e.clientY) - at(d.x, d.y)
      units -= Math.round(units / s.rotorCount) * s.rotorCount
    }
    const dt = Math.max(8, e.timeStamp - d.time)
    d.v = d.v * 0.36 + (units / dt) * 640
    d.angle = a
    d.time = e.timeStamp
    d.x = e.clientX
    d.y = e.clientY
    d.moved = true
    p.seek(p.phase.current + units)
  }
  function end(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    if (!d || !e.isPrimary) return
    drag.current = null
    if (e.type === 'pointercancel' && d.wasPlaying) {
      p.play()
    } else if (!d.moved && e.type === 'pointerup') {
      if (d.wasPlaying) p.goTo(p.slow ? p.phase.current : Math.round(p.phase.current))
      else p.play()
    } else if (!p.slow) p.coast(e.timeStamp - d.time > 90 || e.type === 'pointercancel' ? 0 : d.v)
  }
  return {
    ref: zone,
    onPointerDown,
    onPointerMove,
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  }
}

function Controls({ p, t }: { p: Player; t: Words }) {
  return (
    <div className="transport">
      <div className="play-group">
        <button
          id="previous"
          className="skip"
          disabled={!p.ready}
          aria-label={t.stepBack}
          title={t.stepBack}
          onClick={() => p.step(-1)}
        >
          <ChevronLeft />
        </button>
        <button
          id="play"
          className="spin-button"
          disabled={!p.ready}
          onClick={p.toggle}
          aria-pressed={p.playing}
        >
          {p.playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
          <span>{p.playing ? t.pause : t.play}</span>
        </button>
        <button
          id="next"
          className="skip"
          disabled={!p.ready}
          aria-label={t.stepNext}
          title={t.stepNext}
          onClick={() => p.step(1)}
        >
          <ChevronRight />
        </button>
      </div>
      <div className="speed-group">
        <label htmlFor="speed">
          <Gauge />
          <span>{t.speed}</span>
        </label>
        <input
          type="range"
          id="speed"
          aria-label={t.speed}
          min="0.25"
          max="2"
          step="0.25"
          value={p.speed}
          aria-valuetext={p.speed.toFixed(1) + '×'}
          style={{ '--progress': ((p.speed - 0.25) * 100) / 1.75 + '%' } as CSSProperties}
          onChange={e => p.setSpeed(e.target.valueAsNumber)}
        />
        <output htmlFor="speed">
          {p.speed.toFixed(1)}
          <span>×</span>
        </output>
      </div>
      <button
        id="reverse"
        className="round-control"
        aria-pressed={p.reverse}
        aria-label={p.reverse ? t.forward : t.backwards}
        title={p.reverse ? t.forward : t.backwards}
        onClick={() => {
          p.setReverse(!p.reverse)
          effect('pop')
        }}
      >
        {p.reverse ? <RotateCw /> : <RotateCcw />}
      </button>
    </div>
  )
}

export function Stage({ studio: s, t }: Props) {
  const p = s.player
  const gesture = useSpinGesture(s)
  const frame = s.frames[p.current]
  const wideButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!p.wide) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    wideButton.current?.focus({ preventScroll: true })
    return () => {
      document.body.style.overflow = prev
    }
  }, [p.wide])
  return (
    <section
      className={'stage-card' + (p.wide ? ' wide' : '')}
      id="simulator"
      data-count={s.rotorCount}
      data-playing={p.playing}
      data-view={p.peeking ? 'peek' : 'spin'}
      data-optics={p.peeking ? p.optics : undefined}
      data-mirror={s.mode === 'disc' && (p.turned || p.peeking)}
      data-frame={p.current + 1}
      role={p.wide ? 'dialog' : undefined}
      aria-modal={p.wide || undefined}
      aria-label={t.stage}
    >
      <div className={'stage' + (p.peeking ? ' peeking ' + p.optics : '')} data-shape={s.mode}>
        <Toy studio={s} t={t} />
        <div
          className="spin-zone"
          {...gesture}
          role="slider"
          tabIndex={p.ready ? 0 : -1}
          aria-label={t[s.mode] + ' · ' + t.dragTip}
          aria-disabled={!p.ready}
          aria-valuemin={1}
          aria-valuemax={p.ready ? s.rotorCount : s.positions}
          aria-valuenow={p.current + 1}
          aria-keyshortcuts="ArrowLeft ArrowRight Space"
          aria-describedby={s.mode === 'disc' && p.turned && !p.peeking ? 'mirror-hint' : undefined}
          title={t.dragTip}
        />
        {p.ready && frame && (
          <div className={'eyepiece ' + s.fit}>
            <div className="lens" aria-hidden="true">
              <img draggable="false" src={frame.uri} alt="" />
            </div>
            <button className="peek-button" id="peek" aria-pressed={p.peeking} onClick={p.peek}>
              {p.peeking ? <X /> : <Eye />}
              {p.peeking ? t.normal : t.scope}
            </button>
          </div>
        )}
        {p.peeking && (
          <div className="sight-options" role="group" aria-label={t.scope}>
            {(['eye', 'slow', 'picture'] as const).map(key => {
              const Icon = key === 'eye' ? Eye : key === 'slow' ? ScanLine : Images
              return (
                <button
                  key={key}
                  id={'peek-' + key}
                  aria-pressed={p.optics === key}
                  title={key === 'slow' ? t.slowExplain : t[key]}
                  onClick={() => {
                    p.setOptics(key)
                    effect('pop')
                  }}
                >
                  <Icon />
                  {t[key]}
                </button>
              )
            })}
          </div>
        )}
        {p.peeking && p.optics === 'eye' && (
          <label className="eye-distance" title={t.eyeDistance}>
            <ZoomOut aria-hidden="true" />
            <input
              type="range"
              id="eye-distance"
              min="0"
              max="100"
              value={p.zoom}
              aria-label={t.eyeDistance}
              aria-valuetext={p.zoom === 100 ? t.near : p.zoom === 0 ? t.far : p.zoom + '%'}
              style={{ '--progress': p.zoom + '%' } as CSSProperties}
              onChange={e => p.setZoom(e.target.valueAsNumber)}
            />
            <ZoomIn aria-hidden="true" />
          </label>
        )}
        {p.slow && (
          <span className="slow-tip" title={t.slowExplain}>
            <MoveHorizontal />
            {t.dragSlow}
          </span>
        )}
        {s.mode === 'disc' && p.turned && !p.peeking && (
          <p id="mirror-hint" className="mirror-tip">
            {t.mirrorHint}
          </p>
        )}
        <div className="stage-actions">
          <button
            title={p.wide ? t.shrink : t.expand}
            id="expand"
            ref={wideButton}
            aria-label={p.wide ? t.shrink : t.expand}
            onClick={() => {
              p.setWide(!p.wide)
              effect('pop')
            }}
          >
            {p.wide ? <Minimize2 /> : <Expand />}
          </button>
          {!p.peeking && (
            <button
              id="view-angle"
              aria-pressed={p.turned}
              title={p.turned ? t.straight : t.side}
              aria-label={p.turned ? t.straight : t.side}
              onClick={() => {
                p.setTurned(!p.turned)
                effect('pop')
              }}
            >
              {p.turned ? <Box /> : <Rotate3D />}
            </button>
          )}
        </div>
      </div>
      <Controls p={p} t={t} />
    </section>
  )
}
