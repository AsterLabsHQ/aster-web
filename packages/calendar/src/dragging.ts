import { addDays, compareDates, diffDays, type CalendarDate } from '@aster/ui'
import type { CalendarItem } from './types'

type DragPart = 'bar' | 'start' | 'end'

export type Drag = {
  readonly item: CalendarItem
  readonly part: DragPart
  // The day at which the pointer took the bar.
  readonly from: CalendarDate
  // Before that it may still become a click.
  readonly moving: boolean
  readonly at?: CalendarDate | undefined
}

// The dates of a drop. An end never passes the other one.
export function draftOf({ item, part, from, at }: Drag) {
  const { start, end } = item
  if (!at) return undefined
  const dates =
    part === 'start'
      ? { start: compareDates(at, end) > 0 ? end : at, end }
      : part === 'end'
        ? { start, end: compareDates(at, start) < 0 ? start : at }
        : {
            start: addDays(start, diffDays(from, at)),
            end: addDays(end, diffDays(from, at)),
          }
  return compareDates(dates.start, start) === 0 &&
    compareDates(dates.end, end) === 0
    ? undefined
    : dates
}
