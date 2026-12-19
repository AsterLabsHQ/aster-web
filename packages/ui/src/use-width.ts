import { useState, useCallback } from 'react'
import { watchWidth } from './bulk-width'

export function useMeasurements<WidthSlot>() {
  const [widths, setWidths] = useState<ReadonlyMap<WidthSlot, number>>(
    () => new Map(),
  )
  const report = useCallback((slot: WidthSlot, width: number) => {
    setWidths((prev) =>
      prev.get(slot) === width ? prev : new Map(prev).set(slot, width),
    )
  }, [])
  return { widths, report }
}

export function useWidth<WidthSlot>(
  slot: WidthSlot,
  report: (slot: WidthSlot, width: number) => void,
) {
  return useCallback(
    (element: HTMLElement | null) => {
      if (element)
        return watchWidth(element, (width) => {
          report(slot, width)
        })
    },
    [report, slot],
  )
}
