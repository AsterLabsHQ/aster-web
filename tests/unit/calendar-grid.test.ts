import { describe, expect, it } from 'vitest'
import {
  calendarName,
  dayState,
  monthWeeks,
  moveDay,
  parseDateRange,
} from '../../packages/ui/src/calendar-grid'
import {
  parseCalendarDate as day,
  addDays,
} from '../../packages/ui/src/calendar'

describe('civil calendar navigation', () => {
  it('lays out six consecutive weeks with selectable adjacent months', () => {
    for (const first of [0, 1] as const) {
      const weeks = monthWeeks(day('2024-02-29'), first)
      const start = day(first === 0 ? '2024-01-28' : '2024-01-29')
      expect(weeks).toHaveLength(6)
      for (const week of weeks) expect(week).toHaveLength(7)
      expect(weeks.flat()).toEqual(
        Array.from({ length: 42 }, (_, i) => addDays(start, i)),
      )
    }
  })
  it('clips cells and moves at the civil limits', () => {
    const min = day('0000-01-01'),
      max = day('9999-12-31')
    expect(monthWeeks(min, 0).flat().slice(0, 7)).toEqual([
      ...Array<undefined>(6).fill(undefined),
      min,
    ])
    const last = monthWeeks(max, 1).flat()
    expect(last.filter(Boolean).at(-1)).toEqual(max)
    expect(last.at(-1)).toBeUndefined()
    for (const key of ['ArrowLeft', 'ArrowUp', 'Home', 'PageUp'])
      expect(moveDay(min, key, 1)).toEqual(min)
    for (const key of ['ArrowRight', 'ArrowDown', 'End', 'PageDown'])
      expect(moveDay(max, key, 0)).toEqual(max)
    const format = new Intl.DateTimeFormat('en', {
      year: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    })
    expect(calendarName(format, min)).toBe('January 0000')
    expect(calendarName(format, max)).toBe('December 9999')
  })
  it('moves by days, weeks, months and years, clamping shorter months', () => {
    for (const [from, key, to, shift] of [
      ['2024-01-01', 'ArrowLeft', '2023-12-31', false],
      ['2024-02-29', 'ArrowRight', '2024-03-01', false],
      ['2024-03-07', 'ArrowUp', '2024-02-29', false],
      ['2024-02-29', 'ArrowDown', '2024-03-07', false],
      ['2024-01-31', 'PageDown', '2024-02-29', false],
      ['2023-03-31', 'PageUp', '2023-02-28', false],
      ['2024-02-29', 'PageDown', '2025-02-28', true],
      ['2024-02-29', 'PageUp', '2023-02-28', true],
      ['2024-01-31', 'PageUp', '2023-12-31', false],
      ['2023-12-31', 'PageDown', '2024-01-31', false],
    ] as const)
      expect(moveDay(day(from), key, 0, shift)).toEqual(day(to))
    const sunday = day('2024-03-03')
    expect(moveDay(sunday, 'Home', 0)).toEqual(sunday)
    expect(moveDay(sunday, 'End', 0)).toEqual(day('2024-03-09'))
    expect(moveDay(sunday, 'Home', 1)).toEqual(day('2024-02-26'))
    expect(moveDay(sunday, 'End', 1)).toEqual(sunday)
    expect(moveDay(sunday, 'Tab', 1)).toBeUndefined()
  })
  it('distinguishes endpoints, open ranges and invalid order', () => {
    const a = day('2024-02-28'),
      b = day('2024-03-01'),
      middle = day('2024-02-29')
    expect(dayState(middle, a, b)).toEqual({
      inside: true,
      isStart: false,
      isEnd: false,
    })
    expect(dayState(middle, b, a).inside).toBe(false)
    expect(dayState(a, a, a)).toEqual({
      inside: false,
      isStart: true,
      isEnd: true,
    })
    expect(dayState(a, a, undefined).isStart).toBe(true)
    expect(dayState(b, undefined, b).isEnd).toBe(true)
    expect(dayState(middle, a, undefined).inside).toBe(false)
    const labels = { invalidDateText: 'Invalid', invalidOrderText: 'Order' }
    for (const text of ['2024-02-', '1900-02-29', '-0001-01-01', '10000-01-01'])
      expect(parseDateRange(text, '', labels).error).toBe('Invalid')
    expect(parseDateRange('2024-03-01', '2024-02-29', labels).error).toBe(
      'Order',
    )
    expect(parseDateRange('', '0000-02-29', labels).error).toBeUndefined()
  })
})
