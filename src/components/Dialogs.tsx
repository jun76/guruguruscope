import { useEffect, useLayoutEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileArchive,
  ExternalLink,
  Printer,
  Volume2,
  VolumeX,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react'
import type { Lang, Words } from '../i18n'
import type { Studio } from '../core/studio'
import { latinTitle, portraits, type Mode } from '../core/model'
import { layout, papers, type Paper, type PrintKind, printSvg, type Sheet } from '../core/print'
import { drumKit, printName } from '../core/kit'
import { effect } from '../core/audio'
import { assemblyArt, guidePicture } from '../art/instructions'
import { svgUrl } from '../art/shapes'

import { LanguagePicker, type LocaleProps } from './Header'

type Props = { studio: Studio; t: Words; close: () => void }
function useModal() {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const dialog = ref.current!
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.showModal()
    return () => {
      dialog.close()
      document.body.style.overflow = old
    }
  }, [])
  return { ref, id }
}
export function SoundDialog({
  t,
  lang,
  setLang,
  choose,
}: LocaleProps & { choose: (on: boolean) => void }) {
  const { ref, id } = useModal()
  const off = () => choose(false)
  useLayoutEffect(() => {
    ref.current?.querySelector('h2')?.focus({ preventScroll: true })
  }, [ref])
  return (
    <dialog
      className="modal sound-dialog"
      id="sound-dialog"
      aria-labelledby={id}
      aria-describedby="sound-explain"
      ref={ref}
      onClick={e => {
        if (e.target === ref.current) off()
      }}
      onCancel={e => {
        e.preventDefault()
        off()
      }}
    >
      <div className="sound-card">
        <div className="sound-illustration">
          <LanguagePicker id="welcome-language" t={t} lang={lang} setLang={setLang} />
          <button onClick={off} className="close" aria-label={t.close}>
            <X />
          </button>
          <div className="sound-medal" aria-hidden="true">
            <img src={portraits[1]} alt="" />
            <svg className="note-pair" viewBox="0 0 40 40" focusable="false">
              <path d="M12 10Q12 8 14 7.6L33 3Q35 2.6 35 4.6V27H31.5V11L15.5 15V31.5H12Z" />
              <ellipse cx="9" cy="32" rx="7" ry="5.1" transform="rotate(-22 9 32)" />
              <ellipse cx="28.5" cy="27" rx="7" ry="5.1" transform="rotate(-22 28.5 27)" />
            </svg>
            <svg className="note-single" viewBox="0 0 32 40" focusable="false">
              <path d="M13 31V3Q14 1 16.4 2C17 9 28.5 10.4 28.5 19.7Q28.5 24.1 24.1 27C27.6 18.7 21.3 15.9 16.5 14.7V31Z" />
              <ellipse cx="9.5" cy="31" rx="7.6" ry="5.5" transform="rotate(-23 9.5 31)" />
            </svg>
          </div>
        </div>
        <div className="sound-content">
          <h2 id={id} tabIndex={-1}>
            {t.soundAsk}
          </h2>
          <p id="sound-explain">{t.soundExplain}</p>
          <div className="sound-choices">
            <button id="sound-off" className="plain" onClick={off}>
              <VolumeX />
              {t.soundNo}
            </button>
            <button id="sound-on" className="primary" onClick={() => choose(true)}>
              <Volume2 />
              {t.soundYes}
            </button>
          </div>
          <p className="sound-later">{t.soundLater}</p>
        </div>
      </div>
    </dialog>
  )
}

function Dialog({
  title,
  icon,
  close,
  t,
  children,
  name,
}: {
  title: string
  icon: ReactNode
  name: string
  t: Words
  close: () => void
  children: ReactNode
}) {
  const { ref, id } = useModal()
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      className={'modal ' + name}
      onCancel={e => {
        e.preventDefault()
        close()
      }}
      onClick={e => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="dialog-body">
        <div className="modal-bar">
          <h2 id={id}>
            {icon}
            {title}
          </h2>
          <button className="close" aria-label={t.close} onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

function Instructions({ mode, t }: { mode: Mode; t: Words }) {
  const steps =
    mode === 'disc' ? [t.discHow1, t.discHow2, t.discHow3] : [t.drumHow1, t.drumHow2, t.drumHow3]
  return (
    <div className="assembly">
      <ol>
        {steps.map((step, i) => (
          <li key={step}>
            <img className="instruction" src={svgUrl(guidePicture(assemblyArt[mode][i]))} alt="" />
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p>
        <Scissors />
        {t.caution}
      </p>
    </div>
  )
}

export function Help({ studio: s, t, close }: Props) {
  const [mode, choose] = useState(s.mode)
  return (
    <Dialog title={t.help} icon={<BookOpen />} name="help-dialog" t={t} close={close}>
      <div className="dialog-content">
        <div className="options" role="group" aria-label={t.chooseType}>
          {(['disc', 'drum'] as const).map(m => (
            <button key={m} aria-pressed={mode === m} onClick={() => choose(m)}>
              {t[m]}
            </button>
          ))}
        </div>
        <div className="intro">
          <img src={'/art/' + mode + '.webp'} alt="" />
          <div>
            <h3>{t.learn}</h3>
            <p>{t.intro}</p>
          </div>
        </div>
        <ol>
          <li>{t.tryExample}</li>
          {mode === 'disc' && <li>{t.tryMirror}</li>}
          <li>{t.tryPeek}</li>
          <li>{t.tryFiles}</li>
        </ol>
        <p className="keyboard-hint">{t.stepHint}</p>
        <h3>{t.make}</h3>
        <Instructions mode={mode} t={t} />
      </div>
    </Dialog>
  )
}

export function Guide({ studio: s, t, close, lang }: Props & { lang: Lang }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const [result, setResult] = useState<'copy' | 'copied' | 'manualCopy'>('copy')
  const link = new URL(location.pathname, location.origin)
  link.search = new URLSearchParams({
    lang,
    mode: s.mode,
    frames: String(s.count),
    source: 'images',
  }).toString()
  // The helper receives English instructions even when the linked workshop
  // uses another language. Stable control IDs work in every locale.
  const note = [
    `Create exactly ${s.count} frames of a looping animation for ${latinTitle}.`,
    'Save each frame as a separate square image with a transparent background. PNG works well. Number the files in order starting at 01. Keep the scale and position consistent. Do not repeat the first frame at the end.',
    'If you can use a browser, open the link below. Choose Sound off (#sound-off), add all the files to Images (#image-files), then press Spin (#play) to check the loop.',
    link.href,
  ].join('\n')
  async function copy() {
    try {
      await navigator.clipboard.writeText(note)
      setResult('copied')
      effect('ding')
    } catch {
      ref.current?.select()
      try {
        setResult(document.execCommand('copy') ? 'copied' : 'manualCopy')
      } catch {
        setResult('manualCopy')
      }
    }
  }
  return (
    <Dialog title={t.ai} icon={<Sparkles />} name="ai-dialog" t={t} close={close}>
      <div className="dialog-content">
        <p>{t.aiIntro}</p>
        <textarea
          ref={ref}
          lang="en"
          readOnly
          rows={8}
          aria-label={t.copy}
          value={note}
          onFocus={e => e.target.select()}
        />
        <button className="primary" id="copy-prompt" onClick={copy}>
          {result === 'copied' ? <Check /> : <Copy />}
          <span aria-live="polite">{t[result]}</span>
        </button>
        <a className="mini-link" href="/llms.txt" target="_blank" rel="noreferrer">
          {t.agentGuide}
          <ExternalLink />
        </a>
      </div>
    </Dialog>
  )
}

function useFile(markup: string) {
  const [file, setFile] = useState<{ url: string; markup: string } | null>(null)
  useEffect(() => {
    if (!markup) {
      setFile(null)
      return
    }
    const uri = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml;charset=utf-8' }))
    setFile({ url: uri, markup })
    return () => URL.revokeObjectURL(uri)
  }, [markup])
  return file?.markup === markup ? file.url : ''
}

export function PrintDialog({
  studio: s,
  t,
  close,
  sheet,
  setSheet,
}: Props & { sheet: Sheet; setSheet: (sheet: Sheet) => void }) {
  const [kind, setKind] = useState<PrintKind>(s.mode)
  const [loaded, setLoaded] = useState('')
  const [error, setError] = useState(false)
  const [kitFailed, setKitFailed] = useState(false)
  const update = (newValues: Partial<Sheet>) => setSheet({ ...sheet, ...newValues })
  const page = layout(kind, s.count, sheet)
  const valid = !!page
  const svg = useMemo(
    () => (valid ? printSvg({ kind, count: s.count, frames: s.frames, fit: s.fit, sheet, t }) : ''),
    [kind, s.count, s.frames, s.fit, valid, sheet, t],
  )
  const url = useFile(svg)
  const name = printName(kind, s.count, sheet)
  function saveSet() {
    setKitFailed(false)
    try {
      const bytes = drumKit({ kind: 'drum', count: s.count, frames: s.frames, fit: s.fit, sheet, t })
      const file = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' })
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = printName('drum', s.count, sheet).replace('.svg', '-kit.zip')
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(link.href), 30000)
      effect('ding')
    } catch {
      setKitFailed(true)
    }
  }
  return (
    <Dialog title={t.printTitle} icon={<Printer />} name="print-dialog" t={t} close={close}>
      <div className="print-grid">
        <div className="proof">
          {page && url && (
            <>
              <style>{`@media print { @page { size: ${page.width}mm ${page.height}mm; margin: 0; } }`}</style>
              <img
                id="print-preview"
                key={url}
                alt={t.preview}
                src={url}
                onLoad={() => {
                  setLoaded(url)
                  setError(false)
                }}
                onError={() => setError(true)}
              />
              <div>
                {page.width} × {page.height} mm
              </div>
            </>
          )}
          {error && (
            <p role="alert" className="issue">
              {t.printError}
            </p>
          )}
        </div>
        <div className="sheet-settings">
          {s.mode === 'drum' && (
            <>
              <div className="options parts" role="group" aria-label={t.parts}>
                <button id="print-strips" aria-pressed={kind === 'drum'} onClick={() => setKind('drum')}>
                  {t.bands}
                </button>
                <button id="print-base" aria-pressed={kind === 'base'} onClick={() => setKind('base')}>
                  {t.base}
                </button>
                <button
                  id="print-cover"
                  aria-pressed={kind === 'cover'}
                  onClick={() => setKind('cover')}
                >
                  {t.cover}
                </button>
              </div>
              <p className="sheet-hint">{kind === 'cover' ? t.coverText : t.both + ' ' + t.extraPart}</p>
            </>
          )}
          <label htmlFor="paper" className="paper-title">
            {t.paper}
          </label>
          <select
            id="paper"
            name="paper"
            value={sheet.paper}
            onChange={e => update({ paper: e.target.value as Paper })}
          >
            {Object.entries(papers).map(([name, pair]) => (
              <option key={name} value={name}>
                {name}　{pair.join(' × ')} mm
              </option>
            ))}
            <option value="custom">{t.custom}</option>
          </select>
          {sheet.paper === 'custom' && (
            <div className="custom">
              {(['width', 'height'] as const).map(key => (
                <label key={key}>
                  {t[key]} (mm)
                  <input
                    id={'paper-' + key}
                    type="number"
                    min={210}
                    step="any"
                    inputMode="decimal"
                    value={sheet[key] || ''}
                    onChange={e => update({ [key]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
          )}
          {page ? (
            <div className="measure">
              {t.diameter} <b>{page.diameter}</b> mm
            </div>
          ) : (
            <p role="alert" className="issue">
              {t.sizeError}
            </p>
          )}
          {sheet.paper !== 'A4' && (
            <label className="check">
              <input
                type="checkbox"
                id="enlarge"
                checked={sheet.enlarge}
                onChange={e => update({ enlarge: e.target.checked })}
              />
              {t.fitSheet}
            </label>
          )}
          {kind === 'disc' && (
            <label className="check">
              <input
                type="checkbox"
                id="mirror"
                checked={sheet.mirror}
                onChange={e => update({ mirror: e.target.checked })}
              />
              {t.mirror}
            </label>
          )}
          <p className="sheet-hint">{t.scaleText}</p>
          <div className="print-actions">
            {valid && url ? (
              <a
                className="primary"
                id="download-svg"
                href={url}
                download={name}
                onClick={() => effect('ding')}
              >
                <Download />
                {t.save}
              </a>
            ) : (
              <button className="primary" disabled>
                <Download />
                {t.save}
              </button>
            )}
            <button
              className="plain"
              id="print-now"
              disabled={!valid || !url || loaded !== url}
              onClick={() => window.print()}
            >
              <Printer />
              {t.print}
            </button>
          </div>
          {s.mode === 'drum' && (
            <button id="download-kit" className="mini-link" disabled={!valid} onClick={saveSet}>
              <FileArchive />
              {t.saveKit}
            </button>
          )}
          {kitFailed && (
            <p role="alert" className="issue">
              {t.kitError}
            </p>
          )}
        </div>
      </div>
      <details className="fold">
        <summary>{t.make}</summary>
        <Instructions mode={s.mode} t={t} />
      </details>
    </Dialog>
  )
}
