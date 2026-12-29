import { lazy, Suspense, useLayoutEffect, useId, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  History,
  Printer,
  Volume2,
  VolumeX,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react'
import type { Lang, Words } from '../i18n'
import type { Studio } from '../core/studio'
import { latinTitle, maxVideoBytes, portraits, type Mode } from '../core/model'
import type { Sheet } from '../core/sheet'
import type { PrintKind } from '../core/print'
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

function Instructions({ mode, t }: { mode: Mode | 'insert'; t: Words }) {
  const steps =
    mode === 'disc'
      ? [t.discHow1, t.discHow2, t.discHow3]
      : mode === 'insert'
        ? [t.insertJoin, t.insertCurl, t.insertSet]
        : [t.drumHow1, t.drumHow2, t.drumGlue, t.drumHow3]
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
        {mode === 'drum' && (
          <details className="picture-help">
            <summary>{t.changePictures}</summary>
            <p>{t.insertFit}</p>
            <Instructions mode="insert" t={t} />
          </details>
        )}
        <section className="toy-history">
          <h3>
            <History aria-hidden="true" />
            {t.historyTitle}
          </h3>
          <img
            key={mode}
            src={`/art/history-${mode}.webp`}
            alt={mode === 'disc' ? t.discHistoryArt : t.drumHistoryArt}
            width={960}
            height={440}
            loading="lazy"
          />
          <p>{mode === 'disc' ? t.discHistory : t.drumHistory}</p>
        </section>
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
    source: 'video',
  }).toString()
  // The helper receives English instructions even when the linked workshop
  // uses another language. Stable control IDs work in every locale.
  const note = [
    `Create exactly ${s.count} frames of a seamless looping animation for ${latinTitle}.`,
    `If possible, deliver one animated GIF (up to ${maxVideoBytes / 1_000_000} MB). Make it loop forever with the same delay for each frame.`,
    `If you cannot make an animated GIF, deliver exactly ${s.count} separate PNG files, one per frame, named 01.png through ${String(s.count).padStart(2, '0')}.png.`,
    'Use a square canvas, a transparent background, consistent scale and a steady camera. Do not repeat the first frame at the end.',
    '',
    'If you can use a browser, open the link below and click #sound-off.',
    'For a GIF, load it into #video-file, keep the full loop selected and click #sample-video.',
    'For PNGs, click #source-images and load all files together into #image-files.',
    'When #play is enabled, click it to check the loop.',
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

const PrintPanel = lazy(() => import('./PrintPanel'))

export function PrintDialog({
  studio: s,
  t,
  close,
  sheet,
  setSheet,
}: Props & { sheet: Sheet; setSheet: (sheet: Sheet) => void }) {
  const [kind, setKind] = useState<PrintKind>(s.mode)
  return (
    <Dialog title={t.printTitle} icon={<Printer />} name="print-dialog" t={t} close={close}>
      <Suspense
        fallback={
          <p className="dialog-content" role="status">
            {t.working}…
          </p>
        }
      >
        <PrintPanel studio={s} t={t} sheet={sheet} setSheet={setSheet} kind={kind} setKind={setKind} />
      </Suspense>
      <details className="fold">
        <summary>{kind === 'insert' ? t.changePictures : t.make}</summary>
        {sheet.giant && kind !== 'insert' && (
          <div className="join-guide">
            <div aria-hidden="true" className="join-map">
              {[1, 2, 3, 4].map(n => (
                <span key={n}>{n}</span>
              ))}
            </div>
            <div>
              <strong>{s.mode === 'disc' ? t.front + ' · ' + t.back : t.base}</strong>
              <p>
                {t.tileCut} {t.tileGlue}
              </p>
              {s.mode === 'drum' && (
                <p>
                  {t.giantWrap} {t.giantRing}
                </p>
              )}
            </div>
          </div>
        )}
        <Instructions mode={kind === 'insert' ? 'insert' : s.mode} t={t} />
      </details>
    </Dialog>
  )
}
