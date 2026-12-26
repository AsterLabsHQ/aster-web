import { addDays, diffDays } from '@aster/ui'
import { barRect, type TimelineTick } from './scale'
import type { TimelineLoad, TimelineProps } from './types'

type Dates = Pick<TimelineProps, 'rangeStart' | 'rangeEnd'>

function sum(values: readonly number[], from: number, to: number) {
  return values
    .slice(Math.max(0, from), Math.max(0, to))
    .reduce((total, value) => total + value, 0)
}

// The days with more work than fits, as stretches of days in a row.
export function overloads({ start, planned, available }: TimelineLoad) {
  const over = planned.map(
    (minutes, index) => minutes > (available.at(index) ?? 0),
  )
  return over.flatMap((is, first) => {
    if (!is || (first > 0 && over.at(first - 1) === true)) return []
    const rest = over.indexOf(false, first)
    const days = (rest === -1 ? over.length : rest) - first
    return [
      {
        start: addDays(start, first),
        end: addDays(start, first + days - 1),
        days,
      },
    ]
  })
}

// One cell for each step of the scale that has work.
export function loadCells(load: TimelineLoad, ticks: readonly TimelineTick[]) {
  return ticks.flatMap(({ key, start, end, x, width }) => {
    const from = diffDays(load.start, start)
    const to = diffDays(load.start, end) + 1
    const planned = sum(load.planned, from, to)
    return planned > 0
      ? [
          {
            key,
            x,
            width,
            planned,
            over: planned > sum(load.available, from, to),
          },
        ]
      : []
  })
}

// Where the days with too much work stand, also when a step of the scale has room left.
export function overloadMarks(
  load: TimelineLoad,
  { rangeStart, rangeEnd }: Dates,
  dayWidth: number,
) {
  return overloads(load).flatMap(({ start, end }) => {
    const rect = barRect(start, end, rangeStart, rangeEnd, dayWidth)
    return rect ? [{ key: String(rect.x), ...rect }] : []
  })
}
