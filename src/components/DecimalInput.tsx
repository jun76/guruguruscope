import { useState } from 'react'
import { displayNumber } from '../core/display'

// Keep the user's text during editing. Blurring only formats the visible
// number, so a precise measurement or sample time survives a focus change.
export function DecimalInput({
  id,
  value,
  min,
  max,
  change,
}: {
  id: string
  value: number
  min: number
  max?: number
  change: (n: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <input
      id={id}
      type="number"
      min={min}
      max={max === undefined ? undefined : Math.max(max, displayNumber(max))}
      step="any"
      value={draft ?? (value === 0 && min > 0 ? '' : displayNumber(value))}
      data-value={value}
      inputMode="decimal"
      onBlur={() => setDraft(null)}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      onChange={e => {
        const { value, valueAsNumber } = e.currentTarget
        setDraft(value)
        if (Number.isFinite(valueAsNumber)) change(valueAsNumber)
        else if (min > 0) change(0)
      }}
    />
  )
}
