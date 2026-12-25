import { addDays, type CalendarDate } from './calendar'
import { calendarName } from './calendar-grid'

function formatter(locale: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: 'UTC',
    calendar: 'gregory',
  })
}

export function monthName(locale: string, date: CalendarDate) {
  return calendarName(
    formatter(locale, { year: 'numeric', month: 'long' }),
    date,
  )
}

// The days of a week in full for a screen reader, and short for the eye.
export function weekdayNames(locale: string, first: 0 | 1) {
  const short = formatter(locale, { weekday: 'short' })
  const long = formatter(locale, { weekday: 'long' })
  const sunday = { year: 2024, month: 1, day: 7 }
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(sunday, index + first)
    return { name: calendarName(long, date), text: calendarName(short, date) }
  })
}

export function dayNames(locale: string) {
  const full = formatter(locale, { dateStyle: 'full' })
  return (date: CalendarDate) => calendarName(full, date)
}
