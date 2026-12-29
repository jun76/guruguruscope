import { useEffect, useMemo, useState } from 'react'
import { Download, FileArchive, FileText, Printer } from 'lucide-react'
import { effect } from '../core/audio'
import { displayNumber } from '../core/display'
import { DecimalInput } from './DecimalInput'
import { kitName, kitParts, partPages, printKit, printName, type KitJob } from '../core/kit'
import { layout, printSvg, type PrintJob, type PrintKind } from '../core/print'
import { papers, type Paper, type Sheet } from '../core/sheet'
import type { Studio } from '../core/studio'
import { format, type Words } from '../i18n'

type Preview = { job: PrintJob; urls: string[]; loaded: string[]; failed: boolean }

// All four images must finish loading before we open the system print dialog.
// Never expose a stale download while the selected paper or part is changing.
function usePreview(job: PrintJob | null) {
  const [preview, setPreview] = useState<Preview>()
  useEffect(() => {
    if (!job) {
      setPreview(undefined)
      return
    }
    const urls: string[] = []
    try {
      for (const page of partPages(job)) {
        const file = new Blob([printSvg(page)], { type: 'image/svg+xml;charset=utf-8' })
        urls.push(URL.createObjectURL(file))
      }
      setPreview({ job, urls, loaded: [], failed: false })
    } catch {
      setPreview({ job, urls: [], loaded: [], failed: true })
    }
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [job])

  function report(url: string, success: boolean) {
    setPreview(old => {
      if (!old || !old.urls.includes(url) || old.loaded.includes(url)) return old
      return success ? { ...old, loaded: [...old.loaded, url] } : { ...old, failed: true }
    })
  }
  const current = preview?.job === job ? preview : undefined
  const urls = current?.urls ?? []
  return {
    urls,
    report,
    failed: current?.failed,
    ready: urls.length > 0 && current?.loaded.length === urls.length,
  }
}

function download(bytes: Uint8Array, format: 'zip' | 'pdf', name: string) {
  const file = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/' + format })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  effect('ding')
}

function KitControls({ job, t, valid }: { job: KitJob; t: Words; valid: boolean }) {
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const count = kitParts[job.kind].length * (job.sheet.giant ? 4 : 1)
  const title = count === 1 ? t.insert : format(t.saveKit, count)
  async function saveSet(format: 'zip' | 'pdf') {
    setFailed(false)
    try {
      if (format === 'pdf') setSaving(true)
      const bytes = format === 'pdf' ? await (await import('../core/pdf')).printPdf(job) : printKit(job)
      download(bytes, format, kitName(job, format))
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }
  return (
    <>
      <div role="group" aria-label={title} className="kit-actions" aria-busy={saving}>
        <span role="status">{saving ? t.makingPdf : title}</span>
        <button
          id="download-kit"
          className="kit-format"
          disabled={!valid || saving}
          aria-label={title + ' (ZIP)'}
          onClick={() => saveSet('zip')}
        >
          <FileArchive /> ZIP
        </button>
        <button
          id="download-pdf"
          className="kit-format"
          disabled={!valid || saving}
          aria-label={title + ' (PDF)'}
          onClick={() => saveSet('pdf')}
        >
          <FileText /> PDF
        </button>
      </div>
      {failed && (
        <p role="alert" className="issue">
          {t.kitError}
        </p>
      )}
    </>
  )
}

export default function PrintPanel({
  studio: s,
  t,
  sheet,
  setSheet,
  kind,
  setKind,
}: {
  studio: Studio
  t: Words
  sheet: Sheet
  setSheet: (sheet: Sheet) => void
  kind: PrintKind
  setKind: (kind: PrintKind) => void
}) {
  const [tile, setTile] = useState(0)
  const update = (newValues: Partial<Sheet>) => setSheet({ ...sheet, ...newValues })
  const page = layout(kind, s.count, sheet)
  const valid = !!page
  const job = useMemo(
    () => (valid ? { kind, count: s.count, frames: s.frames, fit: s.fit, sheet, t } : null),
    [kind, s.count, s.frames, s.fit, valid, sheet, t],
  )
  const { urls, ready, failed, report } = usePreview(job)
  const url = urls[tile]
  const name = printName(kind, s.count, sheet, tile)
  const save = sheet.giant ? t.saveOne : t.save
  const joining =
    kind === 'drum'
      ? t.giantRing
      : kind === 'cover'
        ? t.giantWrap
        : kind === 'insert'
          ? t.insertJoin
          : t.giantCircle
  return (
    <div className="print-grid">
      <div className="proof" aria-busy={valid && !ready && !failed}>
        {page && url && (
          <>
            <style>{`@media print {
              @page { size: ${page.width}mm ${page.height}mm; margin: 0; }
              .proof { --sheet-width: ${page.width}mm; --sheet-height: ${page.height}mm; }
            }`}</style>
            {urls.map((src, i) => (
              <img
                id={i === tile ? 'print-preview' : undefined}
                key={src}
                alt={sheet.giant ? t.preview + ' · ' + format(t.pageNo, i + 1) : t.preview}
                src={src}
                onLoad={() => report(src, true)}
                onError={() => report(src, false)}
              />
            ))}
            {sheet.giant && (
              <div className="page-picker" role="group" aria-label={t.preview}>
                {urls.map((src, i) => (
                  <button
                    key={src}
                    id={`print-sheet-${i + 1}`}
                    type="button"
                    aria-label={format(t.pageNo, i + 1)}
                    aria-pressed={tile === i}
                    onClick={() => setTile(i)}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            )}
            <div>
              {displayNumber(page.width)} × {displayNumber(page.height)} mm
            </div>
          </>
        )}
        {failed && (
          <p role="alert" className="issue">
            {t.printError}
          </p>
        )}
      </div>
      <div className="sheet-settings">
        {s.mode === 'disc' ? (
          <>
            <div className="options parts" role="group" aria-label={t.parts}>
              <button id="print-front" aria-pressed={kind === 'disc'} onClick={() => setKind('disc')}>
                {t.front}
              </button>
              <button id="print-back" aria-pressed={kind === 'back'} onClick={() => setKind('back')}>
                {t.back}
              </button>
            </div>
            <p className="sheet-hint">{kind === 'back' ? t.backText : t.frontHint}</p>
          </>
        ) : (
          <>
            <div className="options parts" role="group" aria-label={t.parts}>
              <button id="print-strips" aria-pressed={kind === 'drum'} onClick={() => setKind('drum')}>
                {sheet.giant ? t.giantBands : t.bands}
              </button>
              <button id="print-base" aria-pressed={kind === 'base'} onClick={() => setKind('base')}>
                {t.base}
              </button>
              <button id="print-cover" aria-pressed={kind === 'cover'} onClick={() => setKind('cover')}>
                {t.cover}
              </button>
              <button
                id="print-insert"
                aria-pressed={kind === 'insert'}
                onClick={() => setKind('insert')}
              >
                {t.insert}
              </button>
            </div>
            <p className="sheet-hint">
              {kind === 'insert'
                ? t.insertFit + ' ' + t.insertHint
                : kind === 'cover'
                  ? t.coverText
                  : kind === 'base'
                    ? t.baseHint
                    : t.both + ' ' + t.extraPart}
            </p>
          </>
        )}
        <div className="paper-row">
          <label htmlFor="paper" className="paper-title">
            {t.paper}
          </label>
          <label className="check giant-toggle">
            <input
              type="checkbox"
              id="giant"
              checked={sheet.giant}
              onChange={e => {
                setTile(0)
                update({ giant: e.target.checked })
              }}
            />
            {t.giant}
          </label>
        </div>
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
                <DecimalInput
                  id={'paper-' + key}
                  min={210}
                  value={sheet[key]}
                  change={value => update({ [key]: value })}
                />
              </label>
            ))}
          </div>
        )}
        {page ? (
          <div className="measure" role="status" aria-atomic="true">
            {t.diameter} <b id="print-diameter">{displayNumber(page.diameter)}</b> mm
          </div>
        ) : (
          <p role="alert" className="issue">
            {t.sizeError}
          </p>
        )}
        {sheet.giant && <p className="sheet-hint giant-hint">{joining}</p>}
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
              {save}
            </a>
          ) : (
            <button className="primary" disabled>
              <Download />
              {save}
            </button>
          )}
          <button className="plain" id="print-now" disabled={!ready} onClick={() => window.print()}>
            <Printer />
            {sheet.giant ? t.printFour : t.print}
          </button>
        </div>
        <KitControls
          t={t}
          job={{
            kind: kind === 'insert' ? 'insert' : s.mode,
            count: s.count,
            frames: s.frames,
            fit: s.fit,
            sheet,
            t,
          }}
          valid={valid}
        />
      </div>
    </div>
  )
}
