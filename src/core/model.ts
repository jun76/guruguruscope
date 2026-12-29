import dimensions from './dimensions.json' with { type: 'json' }
import { horse } from '../art/horse'
import { seal } from '../art/seal'
import { rabbit } from '../art/rabbit'
import { picture, svgUrl } from '../art/shapes'

export const latinTitle = 'GuruGuruScope'
export const japaneseTitle = 'ぐるぐるすこーぷ'

export type Count = keyof typeof dimensions.diameter extends `${infer N extends number}` ? N : never
export const counts = Object.keys(dimensions.diameter).map(Number) as Count[]
export const mm = dimensions
export const modes = ['disc', 'drum'] as const
export const sources = ['examples', 'video', 'images'] as const
export const samples = ['horse', 'seal', 'rabbit'] as const
export type Mode = (typeof modes)[number]
export type Source = (typeof sources)[number]
export type Sample = (typeof samples)[number]
export type Fit = 'contain' | 'cover'
export type Frame = {
  name: string
  uri: string
  sampleTime?: number
  // Only our own vector drawings have this field. Imported files are always rasterized.
  drawing?: string
}
export const maxVideoBytes = 10_000_000

export function initialOptions(search: string) {
  const params = new URLSearchParams(search)
  return {
    mode: modes.find(m => m === params.get('mode')) ?? 'disc',
    count: counts.find(n => n === Number(params.get('frames'))) ?? 12,
    source: sources.find(s => s === params.get('source')) ?? 'examples',
    sample: samples.find(s => s === params.get('sample')) ?? 'horse',
  }
}

const artists = { horse, seal, rabbit }
export function example(sample: Sample, count: Count): Frame[] {
  return Array.from({ length: count }, (_, i) => {
    const drawing = artists[sample](i / count)
    return {
      name: `${sample}-${String(i + 1).padStart(2, '0')}`,
      drawing,
      uri: svgUrl(picture(drawing, 512)),
    }
  })
}
export const portraits = samples.map(name =>
  svgUrl(picture(artists[name](name === 'seal' ? 0.56 : 0), 256)),
)
export const wrap = (value: number, length: number) => ((value % length) + length) % length

export function reorder<T>(frames: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= frames.length || to >= frames.length || from === to) return frames
  const copy = [...frames]
  copy.splice(to, 0, ...copy.splice(from, 1))
  return copy
}
