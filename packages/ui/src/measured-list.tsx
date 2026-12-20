import type { ReactNode } from 'react'
import { useMeasurements, useWidth } from './use-width'
import { visibleChoices } from './picker-items'

// The frame uses null, items use their index and overflow labels use the negative hidden count.
type Slot = number | null
export function useMeasuredList(length: number) {
  const { widths, report } = useMeasurements<Slot>()
  const frame = useWidth(null, report)
  const count = visibleChoices(
    length,
    widths.get(null),
    (index) => widths.get(index),
    (hidden) => widths.get(-hidden),
  )
  return { frame, report, count }
}

export function Probe({
  slot,
  report,
  children,
}: {
  slot: Slot
  report: (slot: Slot, width: number) => void
  children: ReactNode
}) {
  const attach = useWidth(slot, report)
  return (
    <span ref={attach} className="flex w-max items-center gap-1">
      {children}
    </span>
  )
}
