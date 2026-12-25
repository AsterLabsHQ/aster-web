import {
  addDays,
  calendarColumns,
  calendarLines,
  calendarSpans,
  compareDates,
  dayNumber,
  dayOfWeek,
  daysInMonth,
  moveDay,
  type CalendarDate,
} from '@aster/ui'
import type { CalendarItem, CalendarScale } from './types'

export type Week = readonly CalendarDate[]

// The weeks that hold the month of a day, or the one week of that day.
export function weeksOf(
  day: CalendarDate,
  scale: CalendarScale,
  weekStartsOn: 0 | 1,
): readonly Week[] {
  const last = daysInMonth(day.year, day.month)
  const from = scale === 'month' ? { ...day, day: 1 } : day
  const to = scale === 'month' ? { ...day, day: last } : day
  const column = (dayOfWeek(from) + 7 - weekStartsOn) % 7
  const start = addDays(from, -column)
  const count = Math.floor((dayNumber(to) - dayNumber(start)) / 7) + 1
  return Array.from({ length: count }, (_, row) =>
    Array.from({ length: 7 }, (_, at) => addDays(start, row * 7 + at)),
  )
}

export type WeekBar = {
  readonly item: CalendarItem
  readonly column: number
  readonly span: number
  readonly line: number
  // It goes on in the week before or after.
  readonly fromBefore: boolean
  readonly goesOn: boolean
}

export type PackedWeek = {
  readonly bars: readonly WeekBar[]
  // How many items each day hides.
  readonly hidden: readonly number[]
}

export function onDay({ start, end }: CalendarItem, day: CalendarDate) {
  return compareDates(start, day) <= 0 && compareDates(end, day) >= 0
}

// The part of an item that lies in a week.
function partOf(item: CalendarItem, week: Week) {
  const first = week.at(0)
  if (!first) return undefined
  const from = dayNumber(item.start) - dayNumber(first)
  const to = dayNumber(item.end) - dayNumber(first)
  if (from > to || to < 0 || from >= week.length) return undefined
  const column = Math.max(0, from)
  return {
    item,
    column,
    span: Math.min(week.length - 1, to) - column + 1,
    // An item that goes on for longer comes first.
    end: to,
    fromBefore: from < 0,
    goesOn: to >= week.length,
  }
}

type Place = Pick<WeekBar, 'column' | 'span'>
export const covers = ({ column, span }: Place, at: number) =>
  at >= column && at < column + span
const meet = (one: Place, other: Place) =>
  one.column < other.column + other.span && other.column < one.column + one.span

// Gives each bar one line for the whole week. A day with more bars than lines says so in its last line.
export function packWeek(
  items: readonly CalendarItem[],
  week: Week,
  lines: number,
): PackedWeek {
  const parts = items
    .flatMap((item) => partOf(item, week) ?? [])
    .sort((a, b) => a.column - b.column || b.end - a.end)
  // The last day of each line so far.
  let ends: readonly number[] = []
  const bars = parts.map((part): WeekBar => {
    const last = part.column + part.span - 1
    const free = ends.findIndex((end) => end < part.column)
    const line = free === -1 ? ends.length : free
    ends = free === -1 ? [...ends, last] : ends.with(free, last)
    return { ...part, line }
  })
  const crowded = week.map((_, at) =>
    bars.some((bar) => bar.line >= lines && covers(bar, at)),
  )
  // The last line of a crowded day holds the count, so no bar may lie there.
  const fits = (bar: WeekBar) =>
    bar.line < lines - 1 ||
    (bar.line < lines && !crowded.some((full, at) => full && covers(bar, at)))
  const shown = bars.filter(fits)
  const hidden = week.map(
    (_, at) => bars.filter((bar) => !fits(bar) && covers(bar, at)).length,
  )
  return { bars: shown, hidden }
}

// The place that a dragged item would get. Nothing else moves for it, and it is never among the hidden ones.
export function draftBar(
  item: CalendarItem,
  week: Week,
  { bars, hidden }: PackedWeek,
  lines: number,
): WeekBar | undefined {
  const part = partOf(item, week)
  if (!part) return undefined
  const counted = hidden.some((count, at) => count > 0 && covers(part, at))
  const free = Array.from({ length: lines }, (_, line) => line).find(
    (line) =>
      !(counted && line === lines - 1) &&
      !bars.some((bar) => bar.line === line && meet(bar, part)),
  )
  return { ...part, line: free ?? lines - 1 }
}

// The classes know a fixed number of places.
export function placeOf({ column, span, line }: WeekBar) {
  const [at, wide, down] = [
    calendarColumns.at(column),
    calendarSpans.at(span - 1),
    calendarLines.at(line),
  ]
  return at === undefined || wide === undefined || down === undefined
    ? undefined
    : { column: at, span: wide, line: down }
}

// How many lines fit into a week. Two are the least: one bar and the count.
export function linesIn(height: number, numbers: number, line: number) {
  if (height <= 0 || line <= 0) return 3
  const fit = Math.floor((height - numbers) / line)
  return Math.max(2, Math.min(calendarLines.length, fit))
}

// The same day a week or a month before or after.
export function stepDay(
  day: CalendarDate,
  scale: CalendarScale,
  weekStartsOn: 0 | 1,
  direction: -1 | 1,
) {
  if (scale === 'week') return addDays(day, 7 * direction)
  const key = direction === 1 ? 'PageDown' : 'PageUp'
  return moveDay(day, key, weekStartsOn) ?? day
}
