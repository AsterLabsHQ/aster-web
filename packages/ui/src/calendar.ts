export type CalendarDate = {
  readonly year: number
  readonly month: number
  readonly day: number
}

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type WorkCalendar = {
  readonly isNonWorking: (date: CalendarDate) => boolean
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 1:
    case 3:
    case 5:
    case 7:
    case 8:
    case 10:
    case 12:
      return 31
    case 4:
    case 6:
    case 9:
    case 11:
      return 30
    case 2:
      return isLeapYear(year) ? 29 : 28
    default:
      throw new RangeError('CALENDAR_INVALID_MONTH')
  }
}

export function isValidDate(date: CalendarDate): boolean {
  if (
    !Number.isInteger(date.year) ||
    !Number.isInteger(date.month) ||
    !Number.isInteger(date.day)
  )
    return false
  if (date.month < 1 || date.month > 12) return false
  return date.day >= 1 && date.day <= daysInMonth(date.year, date.month)
}

function assertValidDate(date: CalendarDate) {
  if (!isValidDate(date)) throw new RangeError('CALENDAR_INVALID_DATE')
}

// Howard Hinnant's civil-to-days formula over proleptic Gregorian dates; epoch 1970-01-01 = 0.
export function dayNumber(date: CalendarDate): number {
  assertValidDate(date)
  const yr = date.year - (date.month <= 2 ? 1 : 0)
  const era = Math.floor(yr / 400)
  const yoe = yr - era * 400
  const m = date.month
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + date.day - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

export function dateFromDayNumber(serial: number): CalendarDate {
  if (!Number.isInteger(serial)) throw new RangeError('CALENDAR_INVALID_SERIAL')
  const shifted = serial + 719468
  const era = Math.floor(shifted / 146097)
  const doe = shifted - era * 146097
  const yoe = Math.floor(
    (doe -
      Math.floor(doe / 1460) +
      Math.floor(doe / 36524) -
      Math.floor(doe / 146096)) /
      365,
  )
  const yr = yoe + era * 400
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1
  const month = mp + (mp < 10 ? 3 : -9)
  const year = yr + (month <= 2 ? 1 : 0)
  return { year, month, day }
}

export function addDays(date: CalendarDate, delta: number): CalendarDate {
  if (!Number.isInteger(delta)) throw new RangeError('CALENDAR_INVALID_DELTA')
  return dateFromDayNumber(dayNumber(date) + delta)
}

export function diffDays(from: CalendarDate, to: CalendarDate): number {
  return dayNumber(to) - dayNumber(from)
}

export function compareDates(a: CalendarDate, b: CalendarDate): number {
  return dayNumber(a) - dayNumber(b)
}

// 0 = Sunday .. 6 = Saturday; 1970-01-01 (serial 0) was Thursday (4).
export function dayOfWeek(date: CalendarDate): Weekday {
  const index = (((dayNumber(date) + 4) % 7) + 7) % 7
  switch (index) {
    case 0:
    case 1:
    case 2:
    case 3:
    case 4:
    case 5:
    case 6:
      return index
    default:
      throw new RangeError('CALENDAR_INVALID_WEEKDAY')
  }
}

export function isWeekend(date: CalendarDate): boolean {
  const dow = dayOfWeek(date)
  return dow === 0 || dow === 6
}

export function formatCalendarDate(date: CalendarDate): string {
  assertValidDate(date)
  const y = String(date.year).padStart(4, '0')
  const m = String(date.month).padStart(2, '0')
  const d = String(date.day).padStart(2, '0')
  return y + '-' + m + '-' + d
}

export function parseCalendarDate(iso: string): CalendarDate {
  const match = /^(-?\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) throw new RangeError('CALENDAR_INVALID_ISO')
  const date: CalendarDate = {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  }
  assertValidDate(date)
  return date
}
