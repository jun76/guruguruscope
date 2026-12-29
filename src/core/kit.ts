import { strToU8, zipSync } from 'fflate'
import { layout, printSvg, type PrintJob, type PrintKind, type Sheet } from './print'
import type { Count } from './model'

export const kitParts = {
  disc: ['disc', 'back'],
  drum: ['drum', 'base', 'cover'],
  insert: ['insert'],
} as const
export type KitJob = PrintJob & { kind: keyof typeof kitParts }

function printStem(kind: PrintKind, count: Count, sheet: Sheet) {
  const size = layout(kind, count, sheet)
  if (!size) return ''
  const paper = sheet.paper === 'custom' ? `${size.width}x${size.height}` : sheet.paper
  return `guruguruscope-${kind}-${count}-${paper}${sheet.giant ? '-giant' : ''}`
}

export function printName(kind: PrintKind, count: Count, sheet: Sheet, tile = 0) {
  const stem = printStem(kind, count, sheet)
  return stem ? stem + (sheet.giant ? `-${tile + 1}of4` : '') + '.svg' : ''
}

export function kitName({ kind, count, sheet }: KitJob, format: 'zip' | 'pdf') {
  return `${printStem(kind, count, sheet)}-kit.${format}`
}

// Keep the preview, the numbered files in a ZIP and the PDF in the same order.
export function* partPages(job: PrintJob): Generator<PrintJob> {
  for (let tile = 0; tile < (job.sheet.giant ? 4 : 1); tile++) yield { ...job, tile }
}

export function* kitPages(job: KitJob) {
  for (const kind of kitParts[job.kind]) yield* partPages({ ...job, kind })
}

export function printKit(job: KitJob) {
  const files: Record<string, Uint8Array> = {}
  for (const page of kitPages(job)) {
    files[printName(page.kind, page.count, page.sheet, page.tile)] = strToU8(printSvg(page))
  }
  return zipSync(files, { level: 1 })
}
