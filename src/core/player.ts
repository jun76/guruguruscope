import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { effect } from './audio'
import { wrap } from './model'
import type { Optics } from '../art/optics'

export function usePlayer(count: number, ready: boolean) {
  const [playing, setPlaying] = useState(false)
  const [current, setCurrent] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [reverse, setReverse] = useState(false)
  const [peeking, setPeeking] = useState(false)
  const [optics, setOptics] = useState<Optics>('eye')
  const [zoom, setZoom] = useState(34)
  const slow = peeking && optics === 'slow'
  const [wide, setWide] = useState(false)
  const [turned, setTurned] = useState(false)
  const phase = useRef(0)
  const slots = useRef(count)
  const draw = useRef<(() => void) | null>(null)
  const fling = useRef(0)
  const wheelLeft = useRef(0)
  const cancelMotion = useCallback(() => {
    cancelAnimationFrame(fling.current)
    wheelLeft.current = 0
  }, [])
  // Position is measured in frame pitches. Keep the same fraction of a turn
  // when changing the count, including while the previous model is on screen.
  const phaseAt = useCallback((n: number) => phase.current * (n / slots.current), [])
  const seek = useCallback((n: number) => {
    phase.current = wrap(n, slots.current)
    setCurrent(wrap(Math.round(n), slots.current))
    draw.current?.()
  }, [])
  useLayoutEffect(() => {
    if (slots.current === count) return
    const next = phaseAt(count)
    slots.current = count
    seek(next)
  }, [count, phaseAt, seek])
  const halt = useCallback(() => {
    cancelMotion()
    setPlaying(false)
  }, [cancelMotion])
  const goTo = useCallback(
    (n: number) => {
      halt()
      seek(n)
    },
    [halt, seek],
  )
  const play = useCallback(() => {
    cancelMotion()
    setPlaying(true)
    effect('crank')
  }, [cancelMotion])
  const toggle = useCallback(() => {
    if (!ready) return
    if (playing) {
      goTo(slow ? phase.current : Math.round(phase.current))
      effect('pop')
    } else play()
  }, [goTo, play, playing, ready, slow])
  const step = useCallback(
    (direction: number) => {
      goTo(Math.round(phase.current) + direction)
      effect('pop')
    },
    [goTo],
  )
  // Keep every fraction of a high-resolution wheel event. Ease the remaining
  // distance over a few display frames, even when events arrive faster than RAF.
  const wheel = useCallback(
    (steps: number) => {
      if (!ready || !steps) return
      const distance = slow ? steps / 12 : steps
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        goTo(phase.current + distance)
        return
      }
      if (wheelLeft.current !== 0) {
        wheelLeft.current += distance
        return
      }
      halt()
      wheelLeft.current = distance
      let last = performance.now()
      function tick(now: number) {
        const left = wheelLeft.current
        const delta =
          Math.abs(left) < 0.001 ? left : left * (1 - Math.exp(-Math.max(0, now - last) / 28))
        last = now
        wheelLeft.current -= delta
        seek(phase.current + delta)
        if (wheelLeft.current !== 0) fling.current = requestAnimationFrame(tick)
      }
      fling.current = requestAnimationFrame(tick)
    },
    [ready, slow, goTo, halt, seek],
  )
  const coast = useCallback(
    (velocity: number) => {
      // Let a flick run down, then settle gently on the nearest drawing.
      const from = phase.current
      const target = Math.round(from + Math.max(-count, Math.min(count, velocity * 0.18)))
      const ms = Math.min(950, 170 + Math.abs(target - from) * 65)
      const start = performance.now()
      const tick = (time: number) => {
        const t = Math.min(1, Math.max(0, (time - start) / ms))
        seek(from + (target - from) * (1 - (1 - t) ** 3))
        if (t < 1) fling.current = requestAnimationFrame(tick)
      }
      fling.current = requestAnimationFrame(tick)
    },
    [count, seek],
  )
  useEffect(() => {
    if (!ready) {
      halt()
      setPeeking(false)
      setTurned(false)
    }
    return cancelMotion
  }, [ready, count, halt, cancelMotion])
  useEffect(() => {
    if (!playing || !ready) return
    let id = 0,
      last = performance.now()
    const advance = (now: number) => {
      if (!document.hidden)
        seek(
          phase.current +
            Math.max(0, Math.min(100, now - last)) * speed * (slow ? 0.001 : 0.012) * (reverse ? -1 : 1),
        )
      last = now
      id = requestAnimationFrame(advance)
    }
    id = requestAnimationFrame(advance)
    return () => cancelAnimationFrame(id)
  }, [playing, ready, reverse, seek, speed, slow])
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      const target = e.target as HTMLElement
      if (document.querySelector('dialog[open]')) return
      if (e.key === 'Escape' && peeking && !wide) {
        setPeeking(false)
        return
      }
      if (e.key === 'Escape' && wide) {
        setWide(false)
        return
      }
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        target.closest('input,video,a,button,select,textarea,dialog,[contenteditable]')
      )
        return
      if (!ready) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        step(e.key === 'ArrowRight' ? 1 : -1)
      }
      if (e.code === 'Space') {
        e.preventDefault()
        if (!e.repeat) toggle()
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [ready, step, toggle, wide, peeking])

  function peek() {
    if (!peeking) setOptics('eye')
    if (!peeking && !playing) play()
    else effect('pop')
    setPeeking(!peeking)
  }
  return {
    ready,
    playing,
    current,
    speed,
    setSpeed,
    reverse,
    setReverse,
    wide,
    setWide,
    turned,
    setTurned,
    peeking,
    optics,
    slow,
    setOptics,
    zoom,
    setZoom,
    setPeeking,
    phase,
    phaseAt,
    draw,
    seek,
    goTo,
    step,
    play,
    halt,
    toggle,
    coast,
    wheel,
    peek,
  }
}
export type Player = ReturnType<typeof usePlayer>
