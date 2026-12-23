import { expect, it } from 'vitest'
import { parseCalendarDate } from '../../packages/ui/src/calendar'
import { createViewpoint } from '../../packages/timeline/src/viewpoint'

const start = parseCalendarDate('2026-12-01')
// December 11, with the line of today in the middle of the day.
const days = { range: 'all', start, dayWidth: 40, todayX: 420 }
const weeks = { ...days, dayWidth: 20, todayX: 210 }

it('goes on around today, or around the middle without it', () => {
  const view = createViewpoint()
  expect(view.fresh()).toBe(true)
  expect(view.follow(days, 0, 500)).toBeUndefined()
  view.keep(days)
  expect(view.fresh()).toBe(false)
  // The line stands at 420 - 300 and stays there.
  expect(view.follow(weeks, 300, 500)).toBe(210 - 120)
  // Also when most of the day is left of the view.
  expect(view.follow(weeks, 415, 500)).toBe(210 - 5)
  // Today is left of the view. December 21 is in the middle, 800 - 250 before.
  expect(view.follow(weeks, 550, 500)).toBe(400 - 250)
  // The range can grow with the scale.
  const wide = {
    ...weeks,
    start: parseCalendarDate('2026-11-01'),
    todayX: 810,
  }
  expect(view.follow(wide, 550, 500)).toBe(1000 - 250)
})

it('keeps the middle of a range without today', () => {
  const view = createViewpoint()
  view.keep({ ...days, todayX: null })
  expect(view.follow({ ...weeks, todayX: null }, 300, 500)).toBe(275 - 250)
})

it('starts over in another range and after it was hidden', () => {
  const view = createViewpoint()
  view.keep(days)
  expect(view.follow({ ...days, range: 'month' }, 0, 500)).toBeUndefined()
  view.forget()
  expect(view.fresh()).toBe(true)
  expect(view.follow(days, 0, 500)).toBeUndefined()
})
