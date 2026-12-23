import { diffDays, type CalendarDate } from '@aster/ui'

type Shown = {
  // Another name is another range: the chart starts over.
  readonly range: string
  readonly start: CalendarDate
  readonly dayWidth: number
  // Where the line of today is, if the range has it.
  readonly todayX: number | null
}

// Remembers which days the chart showed, so another scale goes on around them.
export function createViewpoint() {
  let last: Shown | undefined
  let wanted = false
  return {
    keep(shown: Shown) {
      last = shown
    },
    // Nothing was shown before.
    fresh() {
      return last === undefined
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
    follow(now: Shown, offset: number, width: number) {
      if (last?.range !== now.range) return undefined
      if (last.todayX !== null && now.todayX !== null) {
        const place = last.todayX - offset
        if (place >= 0 && place <= width) return now.todayX - place
      }
      const middle = width / 2
      const days =
        (offset + middle) / last.dayWidth + diffDays(now.start, last.start)
      return days * now.dayWidth - middle
    },
  }
}
