import { expect, it } from 'vitest'
import type { TimePage } from '../../domains/work-items/src/my-time/api'
import {
  byDay,
  daysWithoutEntries,
} from '../../domains/work-items/src/my-time/days'
import { drawAmounts } from '../../packages/ui/src/amount-scale'
import { timeEntries, timeOverview } from '../browser/my-time'

const week = timeOverview('2026-12-20', '2026-12-26')

it('counts the days that are over, had time and have no entry', () => {
  expect(daysWithoutEntries(week.days, '2026-12-23')).toBe(0)
  expect(daysWithoutEntries(week.days, '2026-12-26')).toBe(3)
  const away = week.days.map((day) => ({ ...day, availableMinutes: 0 }))
  expect(daysWithoutEntries(away, '2026-12-26')).toBe(0)
  const standard = week.days.map((day) => {
    const { availableMinutes: _, ...rest } = day
    return rest
  })
  expect(daysWithoutEntries(standard, '2026-12-26')).toBe(3)
})

it('groups the entries by day once, with the total of the server', () => {
  const [late, node, early] = timeEntries
  if (!late || !node || !early) throw Error('Missing entries')
  const pages: TimePage[] = [
    { ...week, items: [late, node] },
    { ...week, items: [node, early] },
  ]
  expect(
    byDay(pages).map(({ date, entries, minutes }) => [
      date,
      entries.length,
      minutes,
    ]),
  ).toEqual([
    ['2026-12-22', 2, 570],
    ['2026-12-21', 1, 240],
  ])
  expect(byDay([])).toEqual([])
})

const size = { width: 100, height: 100 }
const shapes = (value: number, limit: number) =>
  Object.fromEntries(
    drawAmounts(size, [{ value, limit }], [0, 5, 10]).map(({ d, tone }) => [
      tone,
      d,
    ]),
  )

it('draws what fits, what is above it and the room of a day', () => {
  expect(shapes(5, 8)).toEqual({
    grid: 'M0 100H100M0 50H100M0 0H100',
    bar: 'M38 100V54a4 4 0 0 1 4 -4h16a4 4 0 0 1 4 4V100Z',
    over: '',
    limit: 'M32 20h36',
  })
  const more = shapes(10, 8)
  expect(more.bar).toContain('V24a')
  // Two pixels keep the parts apart.
  expect(more.over).toMatch(/^M38 18V4a4/)
})

it('shows work on a day without time, and nothing for an empty day', () => {
  expect(shapes(5, 0)).toMatchObject({ bar: '', limit: '' })
  expect(shapes(5, 0).over).toMatch(/^M38 100V54/)
  expect(shapes(0, 0)).toMatchObject({ bar: '', over: '', limit: '' })
  // A little too much is still seen.
  expect(shapes(8.05, 8).over).toMatch(/^M38 21\.5/)
})
