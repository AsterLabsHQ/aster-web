import { diffDays, type CalendarDate } from '@aster/ui'

type Shown = {
  // Another name is another range: the chart starts over.
  readonly range: string
  readonly start: CalendarDate
  readonly dayWidth: number
}

// Remembers which days the chart showed, so another scale goes on around them.
export function createViewpoint() {
  let last: Shown | undefined
  let wanted = false
  return {
    keep(shown: Shown) {
      last = shown
    },
    forget() {
      last = undefined
    },
    // The caller brings a range with today, and the chart goes there.
    wantToday() {
      wanted = true
    },
    takeToday() {
      const taken = wanted
      wanted = false
      return taken
    },
    // The scroll position that leaves today where it stands. Without today in view, the
    // day in the middle stays. `undefined`: this is another range.
    follow(now: Shown, offset: number, width: number, today: CalendarDate) {
      if (last?.range !== now.range) return undefined
      const todayAt = diffDays(last.start, today) * last.dayWidth - offset
      const place = todayAt >= 0 && todayAt <= width ? todayAt : width / 2
      const days =
        (offset + place) / last.dayWidth + diffDays(now.start, last.start)
      return days * now.dayWidth - place
    },
  }
}
