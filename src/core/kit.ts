import { strToU8, zipSync } from 'fflate'
import { layout, printSvg, type PrintJob, type PrintKind, type Sheet } from './print'
import type { Count } from './model'

export function printName(kind: PrintKind, count: Count, sheet: Sheet) {
  const size = layout(kind, count, sheet)
  if (!size) return ''
  const paper = sheet.paper === 'custom' ? `${size.width}x${size.height}` : sheet.paper
  return `guruguruscope-${kind}-${count}-${paper}.svg`
}

// Keep the same units and enlargement factor across all parts. A small compression
// level lets phones assemble normal-size images within the original tap event.
export function drumKit(job: PrintJob) {
  const files: Record<string, Uint8Array> = {}
  for (const kind of ['drum', 'base', 'cover'] as const) {
    const data = printSvg({ ...job, kind })
    files[printName(kind, job.count, job.sheet)] = strToU8(data)
  }
  return zipSync(files, { level: 1 })
}
