import {
  addDays,
  compareDates,
  dayNumber,
  dayOfWeek,
  daysInMonth,
  parseCalendarDate,
  type CalendarDate,
} from './calendar'

type FirstDay = 0 | 1
const minimum = { year: 0, month: 1, day: 1 }
const maximum = { year: 9999, month: 12, day: 31 }

function read(text: string) {
  if (text.length !== 10) return undefined
  try {
    return parseCalendarDate(text)
  } catch {
    return undefined
  }
}

export function parseDateRange(
  startText: string,
  endText: string,
  labels: { invalidDateText: string; invalidOrderText: string },
) {
  const start = read(startText)
  const end = read(endText)
  const invalidStart = startText !== '' && !start
  const invalidEnd = endText !== '' && !end
  const error =
    invalidStart || invalidEnd
      ? labels.invalidDateText
      : start && end && compareDates(start, end) > 0
        ? labels.invalidOrderText
        : undefined
  return { start, end, error, invalidStart, invalidEnd }
}

function column(date: CalendarDate, first: FirstDay) {
  return (dayOfWeek(date) + 7 - first) % 7
}

export function monthWeeks(date: CalendarDate, first: FirstDay) {
  const head = { ...date, day: 1 }
  const start = addDays(head, -column(head, first))
  return Array.from({ length: 6 }, (_, row) =>
    Array.from({ length: 7 }, (_, col) => {
      const day = addDays(start, row * 7 + col)
      return day.year < 0 || day.year > 9999 ? undefined : day
    }),
  )
}

export function moveDay(
  date: CalendarDate,
  key: string,
  first: FirstDay,
  shift = false,
): CalendarDate | undefined {
  let delta: number
  switch (key) {
    case 'PageUp':
    case 'PageDown': {
      const next =
        date.year * 12 +
        date.month -
        1 +
        (key === 'PageUp' ? -1 : 1) * (shift ? 12 : 1)
      if (next < 0 || next >= 120000) return date
      const year = Math.floor(next / 12)
      const month = (next % 12) + 1
      return { year, month, day: Math.min(date.day, daysInMonth(year, month)) }
    }
    case 'Home':
      delta = -column(date, first)
      break
    case 'End':
      delta = 6 - column(date, first)
      break
    case 'ArrowLeft':
      delta = -1
      break
    case 'ArrowRight':
      delta = 1
      break
    case 'ArrowUp':
      delta = -7
      break
    case 'ArrowDown':
      delta = 7
      break
    default:
      return undefined
  }
  const moved = addDays(date, delta)
  return moved.year < 0 ? minimum : moved.year > 9999 ? maximum : moved
}

export function dayState(
  date: CalendarDate,
  start: CalendarDate | undefined,
  end: CalendarDate | undefined,
) {
  const isStart = start !== undefined && compareDates(start, date) === 0
  const isEnd = end !== undefined && compareDates(end, date) === 0
  const inside =
    start !== undefined &&
    end !== undefined &&
    compareDates(start, date) < 0 &&
    compareDates(end, date) > 0
  return { isStart, isEnd, inside }
}

// Intl formats an instant. Keep civil arithmetic independent of the local time zone.
export function calendarName(
  formatter: Intl.DateTimeFormat,
  date: CalendarDate,
) {
  const stamp = dayNumber(date) * 86400000
  if (date.year !== 0) return formatter.format(stamp)
  return formatter
    .formatToParts(stamp)
    .map((part) => (part.type === 'year' ? '0000' : part.value))
    .join('')
}
