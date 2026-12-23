import { expect, it } from 'vitest'
import {
  formatCalendarDate,
  parseCalendarDate,
} from '../../packages/ui/src/calendar'
import {
  aroundToday,
  chartPeriods,
  fittingScale,
  movePeriod,
  periodAt,
  showsDay,
  type ChartPeriod,
} from '../../domains/work-items/src/chart-period'

const day = parseCalendarDate
const period = (start: string, end: string) => ({
  start: day(start),
  end: day(end),
})
const text = (one: ChartPeriod | undefined) =>
  one && formatCalendarDate(one.start) + ' ' + formatCalendarDate(one.end)

it('offers periods around today', () => {
  // A Wednesday.
  const texts = (first: 0 | 1) =>
    chartPeriods(day('2026-12-23'), first).map(
      (one) => one.id + ' ' + (text(one) ?? ''),
    )
  expect(texts(1)).toEqual([
    'week 2026-12-21 2026-12-27',
    'twoWeeks 2026-12-21 2027-01-03',
    'month 2026-12-01 2026-12-31',
    'twoMonths 2026-11-01 2026-12-31',
    'nextTwoWeeks 2026-12-23 2027-01-05',
    'nextTwoMonths 2026-12-23 2027-02-22',
    'nextYear 2026-12-23 2027-12-22',
  ])
  expect(texts(0)[0]).toBe('week 2026-12-20 2026-12-26')
  // The first day of a week belongs to that week.
  expect(text(chartPeriods(day('2026-12-21'), 1)[0])).toBe(
    '2026-12-21 2026-12-27',
  )
  // February has no 31st.
  expect(text(chartPeriods(day('2026-12-31'), 1)[5])).toBe(
    '2026-12-31 2027-02-27',
  )
})

it('shows a plan from a little before today', () => {
  const today = day('2026-12-23')
  expect(text(aroundToday(today, 1, 'week'))).toBe('2026-12-14 2027-02-14')
  expect(text(aroundToday(today, 0, 'day'))).toBe('2026-12-13 2027-02-13')
  expect(text(aroundToday(today, 1, 'month'))).toBe('2026-11-01 2027-05-31')
  // At most a year, also with a leap day in it.
  expect(text(aroundToday(today, 1, 'year'))).toBe('2026-09-01 2027-08-31')
})

it('moves whole months by months and other periods by their days', () => {
  const pair = period('2026-11-01', '2026-12-31')
  expect(text(movePeriod(pair, 1))).toBe('2027-01-01 2027-02-28')
  expect(text(movePeriod(pair, -1))).toBe('2026-09-01 2026-10-31')
  const week = period('2026-12-21', '2026-12-27')
  expect(text(movePeriod(week, 1))).toBe('2026-12-28 2027-01-03')
  expect(text(movePeriod(week, -2))).toBe('2026-12-07 2026-12-13')
  // The calendar ends.
  expect(movePeriod(period('9999-12-01', '9999-12-31'), 1)).toBeUndefined()
  expect(movePeriod(period('0001-01-01', '0001-01-07'), -1)).toBeUndefined()
  expect(movePeriod(period('0001-01-01', '0002-06-30'), -1)).toBeUndefined()
})

it('comes back to today in steps of its own length', () => {
  const today = day('2026-12-23')
  const back = (one: ChartPeriod) => {
    const next = periodAt(one, today)
    expect(showsDay(next, today)).toBe(true)
    return text(next)
  }
  expect(back(period('2027-03-01', '2027-04-30'))).toBe('2026-11-01 2026-12-31')
  expect(back(period('2025-01-01', '2025-02-28'))).toBe('2026-11-01 2026-12-31')
  expect(back(period('2027-01-04', '2027-01-10'))).toBe('2026-12-21 2026-12-27')
  expect(back(period('2026-01-05', '2026-01-11'))).toBe('2026-12-21 2026-12-27')
})

it('looks closer at a short period', () => {
  const scale = (start: string, end: string) => fittingScale(period(start, end))
  expect(scale('2026-12-21', '2026-12-27')).toBe('day')
  expect(scale('2026-12-01', '2026-12-31')).toBe('day')
  expect(scale('2026-11-01', '2026-12-31')).toBe('week')
  expect(scale('2026-12-23', '2027-12-22')).toBe('quarter')
  expect(scale('2020-11-01', '2026-12-31')).toBe('year')
})
