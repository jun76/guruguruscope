import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  CircleAlert,
  Film as FilmIcon,
  ImagePlus,
  Plus,
  Trash2,
} from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Studio } from '../core/studio'
import type { Words } from '../i18n'
import { effect } from '../core/audio'

export function Film({ studio: s, t }: { studio: Studio; t: Words }) {
  const { player: p, frames, editing } = s
  const ref = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const total = s.positions
  const selected = frames.length > 0 ? Math.min(p.current, frames.length - 1) : 0
  const canEdit = frames.length > 0 && !s.busy
  const imageFiles = s.source === 'images'
  useEffect(() => {
    const rail = ref.current
    if (!rail || p.playing) return
    const cell = rail.children[p.current] as HTMLElement | undefined
    if (cell) {
      if (cell.offsetLeft < rail.scrollLeft) rail.scrollLeft = cell.offsetLeft
      if (cell.offsetLeft + cell.offsetWidth > rail.scrollLeft + rail.clientWidth)
        rail.scrollLeft = cell.offsetLeft + cell.offsetWidth - rail.clientWidth
    }
  }, [p.current, p.playing, total])
  function changeOrder() {
    if (!editing) p.goTo(selected)
    s.setEditing(!editing)
    effect('pop')
  }
  return (
    <section className="sequence" aria-labelledby="film-label" inert={p.wide}>
      <div className="film-title">
        <h2 id="film-label">
          <FilmIcon />
          {t.frames}
        </h2>
        <div className="counter">
          <strong>{String(p.current + 1).padStart(2, '0')}</strong>
          <span>/</span>
          {p.ready ? s.rotorCount : total}
        </div>
        <div className="film-tools">
          {canEdit && (
            <button id="reorder" className="mini-link" aria-pressed={editing} onClick={changeOrder}>
              {editing ? <Check /> : <ArrowLeftRight />}
              {editing ? t.done : t.arrange}
            </button>
          )}
        </div>
      </div>
      <div className={'celluloid' + (editing ? ' editing' : '')}>
        <div
          className="film"
          ref={ref}
          role="group"
          aria-labelledby="film-label"
          tabIndex={s.busy || (!frames.length && !imageFiles) ? 0 : undefined}
          onKeyDown={e => {
            if (e.altKey || e.metaKey || e.ctrlKey || !(e.target instanceof HTMLButtonElement)) return
            const i = Number(e.target.dataset.index) - 1
            const next =
              e.key === 'Home'
                ? 0
                : e.key === 'End'
                  ? frames.length - 1
                  : e.key === 'ArrowLeft'
                    ? i - 1
                    : e.key === 'ArrowRight'
                      ? i + 1
                      : null
            if (next === null || next < 0 || next >= frames.length) return
            e.preventDefault()
            p.goTo(next)
            const cell = ref.current?.children[next] as HTMLButtonElement | undefined
            cell?.focus({ preventScroll: true })
          }}
          style={{ '--count': total } as CSSProperties}
        >
          {Array.from({ length: total }, (_, i) => {
            const f = frames[i],
              here = i === p.current
            return (
              <button
                key={i}
                data-index={i + 1}
                data-sample-time={f?.sampleTime}
                id={'frame-' + (i + 1)}
                aria-current={here ? 'step' : undefined}
                title={f?.name ?? t.empty}
                aria-label={t.frame + ' ' + (i + 1) + ' ' + (f?.drawing ? '' : (f?.name ?? t.empty))}
                className={
                  'cell ' + s.fit + (over === i ? ' target' : '') + (active === i ? ' held' : '')
                }
                disabled={s.busy || (!f && !imageFiles)}
                draggable={!!f}
                onDragStart={e => {
                  setActive(i)
                  p.goTo(i)
                  e.dataTransfer.effectAllowed = 'move'
                  e.dataTransfer.setData('text/plain', String(i))
                }}
                onDragOver={e => {
                  if (active !== null && f) {
                    e.preventDefault()
                    setOver(i)
                  }
                }}
                onDrop={e => {
                  e.preventDefault()
                  if (active !== null && f) s.moveFrame(active, i)
                  setOver(null)
                  setActive(null)
                }}
                onDragEnd={() => {
                  setActive(null)
                  setOver(null)
                }}
                onClick={() => {
                  if (!f && imageFiles) s.pickImage()
                  else {
                    p.goTo(i)
                    effect('pop')
                  }
                }}
              >
                {f ? <img draggable="false" src={f.uri} alt="" /> : imageFiles ? <Plus /> : null}
                {i >= s.count && <CircleAlert className="overflow-icon" />}
              </button>
            )
          })}
        </div>
      </div>
      {editing && canEdit && (
        <div className="edit-tools" role="group" aria-label={t.actions}>
          <span>{t.reorderHelp}</span>
          <button
            id="move-left"
            disabled={selected === 0}
            onClick={() => s.moveFrame(selected, selected - 1)}
          >
            <ArrowLeft />
            {t.moveBack}
          </button>
          <button
            id="move-right"
            disabled={selected >= frames.length - 1}
            onClick={() => s.moveFrame(selected, selected + 1)}
          >
            {t.moveNext}
            <ArrowRight />
          </button>
          {imageFiles && (
            <>
              <button id="replace" onClick={() => s.pickImage(selected)}>
                <ImagePlus />
                {t.replace}
              </button>
              <button id="remove" onClick={() => s.removeImage(selected)}>
                <Trash2 />
                {t.remove}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  )
}
