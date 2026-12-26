import type { TimelineScale } from '@aster/timeline'
import {
  addDays,
  compareDates,
  dayOfWeek,
  daysInMonth,
  diffDays,
  type CalendarDate,
} from '@aster/ui'

// The dates that a person chose for the chart.
export type ChartPeriod = {
  readonly start: CalendarDate
  readonly end: CalendarDate
}

export function monthsLater(
  { year, month, day }: CalendarDate,
  months: number,
): CalendarDate {
  const index = year * 12 + month - 1 + months
  const y = Math.floor(index / 12)
  const m = index - y * 12 + 1
  return { year: y, month: m, day: Math.min(day, daysInMonth(y, m)) }
}

function firstOfMonth(date: CalendarDate): CalendarDate {
  return { ...date, day: 1 }
}

// Whole months from the month of `date`.
function months(date: CalendarDate, count: number): ChartPeriod {
  const start = firstOfMonth(date)
  return { start, end: addDays(monthsLater(start, count), -1) }
}

export function startOfWeek(date: CalendarDate, weekStartsOn: 0 | 1) {
  return addDays(date, -((dayOfWeek(date) + 7 - weekStartsOn) % 7))
}

// What a plan shows before a person chooses dates: mostly what comes next, and more of it
// from far away.
export function aroundToday(
  today: CalendarDate,
  weekStartsOn: 0 | 1,
  scale: TimelineScale,
): ChartPeriod {
  switch (scale) {
    case 'day':
    case 'week': {
      const start = addDays(startOfWeek(today, weekStartsOn), -7)
      return { start, end: addDays(start, 9 * 7 - 1) }
    }
    case 'month':
    case 'two-months':
      return months(monthsLater(firstOfMonth(today), -1), 7)
    case 'quarter':
    case 'half-year':
    case 'year':
      return months(monthsLater(firstOfMonth(today), -3), 12)
  }
}

export function chartPeriods(today: CalendarDate, weekStartsOn: 0 | 1) {
  const week = startOfWeek(today, weekStartsOn)
  // January and February, March and April, and so on.
  const pair = monthsLater(firstOfMonth(today), -((today.month - 1) % 2))
  return [
    { id: 'week', start: week, end: addDays(week, 6) },
    { id: 'twoWeeks', start: week, end: addDays(week, 13) },
    { id: 'month', ...months(today, 1) },
    { id: 'twoMonths', ...months(pair, 2) },
    { id: 'nextTwoWeeks', start: today, end: addDays(today, 13) },
    {
      id: 'nextTwoMonths',
      start: today,
      end: addDays(monthsLater(today, 2), -1),
    },
    { id: 'nextYear', start: today, end: addDays(monthsLater(today, 12), -1) },
  ] as const
}

// How many months the period has, if it has only whole ones.
function wholeMonths({ start, end }: ChartPeriod) {
  if (start.day !== 1 || end.day !== daysInMonth(end.year, end.month)) return
  return (end.year - start.year) * 12 + end.month - start.month + 1
}

// The period as many times further as `steps` says. Months stay whole months.
// `undefined`: the calendar ends there.
export function movePeriod(
  period: ChartPeriod,
  steps: number,
): ChartPeriod | undefined {
  const count = wholeMonths(period)
  const { start, end } = period
  const days = (diffDays(start, end) + 1) * steps
  const next =
    count === undefined
      ? { start: addDays(start, days), end: addDays(end, days) }
      : months(monthsLater(start, count * steps), count)
  return next.start.year >= 1 && next.end.year <= 9999 ? next : undefined
}

// The same length, moved step by step until it shows `today`.
export function periodAt(
  period: ChartPeriod,
  today: CalendarDate,
): ChartPeriod {
  const { start } = period
  const count = wholeMonths(period)
  const steps =
    count === undefined
      ? diffDays(start, today) / (diffDays(start, period.end) + 1)
      : ((today.year - start.year) * 12 + today.month - start.month) / count
  return movePeriod(period, Math.floor(steps)) ?? period
}

export function showsDay({ start, end }: ChartPeriod, day: CalendarDate) {
  return compareDates(start, day) <= 0 && compareDates(day, end) <= 0
}

// The finest scale at which about one screen shows the whole period.
export function fittingScale({ start, end }: ChartPeriod): TimelineScale {
  const days = diffDays(start, end) + 1
  if (days <= 35) return 'day'
  if (days <= 70) return 'week'
  if (days <= 130) return 'month'
  if (days <= 220) return 'two-months'
  if (days <= 400) return 'quarter'
  return days <= 800 ? 'half-year' : 'year'
}

const longestYears = 10
export const longestPeriod = { years: longestYears, days: longestYears * 366 }
