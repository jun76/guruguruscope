import { mm, type Count } from './model'

export const papers = {
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
  B4: [257, 364],
  B3: [364, 515],
  B2: [515, 728],
  B1: [728, 1030],
  B0: [1030, 1456],
} as const
export type Paper = keyof typeof papers | 'custom'
export type Sheet = {
  paper: Paper
  width: number
  height: number
  mirror: boolean
  giant: boolean
}
export const defaultSheet: Sheet = {
  paper: 'A4',
  width: 210,
  height: 297,
  mirror: true,
  giant: false,
}

// Fit the A4 design uniformly into either orientation. Keep the same physical
// scale for every part, even when the strips and the base rotate on the page.
export function sheetSize(count: Count, sheet: Sheet) {
  const pair = sheet.paper === 'custom' ? [sheet.width, sheet.height] : papers[sheet.paper]
  const short = Math.min(...pair)
  const long = Math.max(...pair)
  const [a4Short, a4Long] = papers.A4
  if (!Number.isFinite(long) || !(short >= a4Short && long >= a4Long)) return null

  const factor = Math.min(short / a4Short, long / a4Long)
  const partScale = sheet.giant ? 2 : 1
  const partDiameter = mm.diameter[count]
  const diameter = partDiameter * partScale * factor
  return { short, long, factor, partScale, partDiameter, diameter }
}
