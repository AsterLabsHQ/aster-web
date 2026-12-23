import { expect, it } from 'vitest'
import { parseCalendarDate } from '../../packages/ui/src/calendar'
import { createViewpoint } from '../../packages/timeline/src/viewpoint'

const day = parseCalendarDate
const today = day('2026-12-11')

it('goes on around today, or around the middle without it', () => {
  const view = createViewpoint()
  const days = { range: 'all', start: day('2026-12-01'), dayWidth: 40 }
  const weeks = { ...days, dayWidth: 20 }
  expect(view.follow(days, 0, 500, today)).toBeUndefined()
  view.keep(days)
  // Today stands at 400 - 300 and stays there.
  expect(view.follow(weeks, 300, 500, today)).toBe(200 - 100)
  // Today is left of the view. December 21 is in the middle, 800 - 250 before.
  expect(view.follow(weeks, 550, 500, today)).toBe(400 - 250)
  // The range can grow with the scale.
  const wide = { ...weeks, start: day('2026-11-01') }
  expect(view.follow(wide, 550, 500, today)).toBe(1000 - 250)
})

it('starts over in another range and after it was hidden', () => {
  const view = createViewpoint()
  const shown = { range: 'week', start: day('2026-12-01'), dayWidth: 40 }
  view.keep(shown)
  expect(
    view.follow({ ...shown, range: 'month' }, 0, 500, today),
  ).toBeUndefined()
  view.forget()
  expect(view.follow(shown, 0, 500, today)).toBeUndefined()
})
