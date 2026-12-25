import { useState } from 'react'
import type { BoundPendingMove } from './navigation'
import type { TimelineRow } from './types'

type Place = {
  // -1: the header of the table beside the chart, or nothing at all.
  readonly row: number
  // The item in that row. Another one can take its place.
  readonly rowId: string | undefined
  readonly barId: string | undefined
  // The day that going up and down keeps to.
  readonly midpoint: number | undefined
}

const at = (row: number, rowId?: string): Place => ({
  row,
  rowId,
  barId: undefined,
  midpoint: undefined,
})

// Where a person is: one row, a bar in it, and a move that waits for rows to load.
export function useCursor({
  rowCount,
  resultKey,
  rangeKey,
  keepsRow,
  idOf,
}: {
  readonly rowCount: number
  readonly resultKey: string
  readonly rangeKey: string
  // Another result starts at the first row, unless an open item says where to be.
  readonly keepsRow: boolean
  readonly idOf: (row: number) => string | undefined
}) {
  const first = rowCount > 0 ? 0 : -1
  const [shown, setShown] = useState({ resultKey, rangeKey })
  const [place, setPlace] = useState(() => at(first))
  const [pending, setPending] = useState<BoundPendingMove>()
  let next = place
  if (shown.resultKey !== resultKey) next = at(keepsRow ? place.row : first)
  else if (shown.rangeKey !== rangeKey) next = { ...place, midpoint: undefined }
  if (next !== place) {
    setShown({ resultKey, rangeKey })
    setPending(undefined)
  }
  // The row that is gone does not come back when the result grows again.
  if (rowCount <= 0) {
    if (next.row !== -1) {
      next = at(-1)
      setPending(undefined)
    }
  } else if (next.row >= rowCount) next = at(rowCount - 1)
  if (next !== place) setPlace(next)
  return {
    row: next.row,
    barId: next.barId,
    midpoint: next.midpoint,
    pending,
    // Without a day, it keeps to the one before.
    go: (row: number, barId?: string, midpoint?: number) => {
      const rowId = idOf(row)
      setPending(undefined)
      setPlace((before) => ({
        row,
        rowId,
        barId,
        midpoint: midpoint ?? before.midpoint,
      }))
    },
    wait: setPending,
    // The rows that are here now can hold something else.
    settle: (
      source: TimelineRow | undefined,
      hasBar: (id: string) => boolean,
    ) => {
      if (pending) return
      const { row, rowId, barId, midpoint } = next
      if (row < 0 || !source || source.kind === 'group') {
        if (
          rowId !== undefined ||
          barId !== undefined ||
          midpoint !== undefined
        )
          setPlace(at(row))
      } else if (rowId !== undefined && source.id !== rowId)
        setPlace(at(row, source.id))
      else if (barId !== undefined && !hasBar(barId))
        setPlace({ ...next, barId: undefined })
    },
  }
}
