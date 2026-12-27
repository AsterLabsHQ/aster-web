import { expect, it } from 'vitest'
import { parseCalendarDate } from '../../packages/ui/src/calendar'
import { hoursRefusal } from '../../apps/web/src/server/hours-refusal'
import type { Snapshot } from '../../domains/organization/src/member-hours/api'
import {
  beginHours,
  hoursRequest,
  reviewHours,
  type Period,
} from '../../domains/organization/src/member-hours/form'

const previous = {
  startDate: '2028-03-01',
  endDate: '2028-03-03',
  minutes: 180,
}
const extra = { startDate: '2028-04-01', endDate: '2028-04-01', minutes: 0 }
const base: Snapshot = {
  revision: 7,
  standardDailyMinutes: 480,
  dailyMinutes: 450,
  absences: [previous],
}

function away(id: number, from: string, hours: string, to?: string): Period {
  return {
    id,
    start: parseCalendarDate(from),
    end: to !== undefined ? parseCalendarDate(to) : undefined,
    hours,
  }
}

it('omits inherited hours and explicitly replaces the whole list, even when empty', () => {
  const inherited = beginHours({
    revision: 0,
    standardDailyMinutes: 480,
    absences: [],
  })
  expect(hoursRequest(inherited)).toEqual({
    body: { expectedRevision: 0, absences: [] },
    unchanged: true,
  })
  expect(hoursRequest({ ...inherited, inherit: false })).toEqual({
    body: { expectedRevision: 0, dailyMinutes: 480, absences: [] },
    unchanged: false,
  })
  const edit = beginHours(base)
  expect(hoursRequest(edit)).toEqual({
    body: { expectedRevision: 7, dailyMinutes: 450, absences: [previous] },
    unchanged: true,
  })
  expect(hoursRequest({ ...edit, inherit: true })).toEqual({
    body: { expectedRevision: 7, absences: [previous] },
    unchanged: false,
  })
  expect(hoursRequest({ ...edit, periods: [] })).toEqual({
    body: { expectedRevision: 7, dailyMinutes: 450, absences: [] },
    unchanged: false,
  })
})

it('orders periods for the server, preserving the draft and treating a start alone as one day', () => {
  const edit = beginHours(base)
  const periods = [...edit.periods, away(1, '2028-02-29', '0:00')]
  expect(hoursRequest({ ...edit, daily: '6:05', periods })).toEqual({
    body: {
      expectedRevision: 7,
      dailyMinutes: 365,
      absences: [
        { startDate: '2028-02-29', endDate: '2028-02-29', minutes: 0 },
        previous,
      ],
    },
    unchanged: false,
  })
  expect(periods.map((row) => row.id)).toEqual([0, 1])
})

it('checks inclusive bounds and rejects overlap, excess time and incomplete entries', () => {
  const edit = beginHours(base)
  const withRow = (row: Period) =>
    hoursRequest({ ...edit, periods: [...edit.periods, row] })
  expect(withRow(away(1, previous.endDate, '1:00'))).toEqual({
    problem: { reason: 'overlap', id: 1 },
  })
  expect(withRow(away(1, '2028-03-04', '7:31'))).toEqual({
    problem: { reason: 'hours', id: 1 },
  })
  expect(withRow(away(1, '0000-10-03', '1:00'))).toEqual({
    problem: { reason: 'dates', id: 1 },
  })
  expect(
    withRow({ ...away(1, '2028-03-04', '0:00'), start: undefined }),
  ).toEqual({
    problem: { reason: 'dates', id: 1 },
  })
  expect(withRow(away(1, '2024-01-01', '0:00', '2025-01-01'))).toEqual({
    problem: { reason: 'long', id: 1 },
  })
  expect(withRow(away(1, '2024-01-01', '0:00', '2024-12-31'))).toMatchObject({
    body: {
      absences: [{ startDate: '2024-01-01', endDate: '2024-12-31' }, previous],
    },
  })
  expect(hoursRequest({ ...edit, daily: '0:00' })).toEqual({
    problem: { reason: 'daily' },
  })
  expect(
    hoursRequest({
      ...edit,
      periods: Array.from({ length: 201 }, (_, i) =>
        away(i, '2028-01-01', '0:00'),
      ),
    }),
  ).toEqual({ problem: { reason: 'many' } })
})

it('keeps a saved period when a shorter working day caps its hours', () => {
  expect(hoursRequest({ ...beginHours(base), daily: '2:00' })).toEqual({
    body: { expectedRevision: 7, dailyMinutes: 120, absences: [previous] },
    unchanged: false,
  })
})

it('rebases explicit additions and removals and keeps the current values of untouched settings', () => {
  const draft = {
    ...beginHours(base),
    periods: [away(1, '2028-02-28', '1:30')],
    next: 2,
  }
  const latest = {
    ...base,
    revision: 9,
    dailyMinutes: 390,
    absences: [previous, extra],
  }
  const reviewed = reviewHours(draft, latest)
  expect(reviewed.review).toBe(true)
  expect(reviewed.base).toEqual(latest)
  expect(hoursRequest(reviewed)).toEqual({
    body: {
      expectedRevision: 9,
      dailyMinutes: 390,
      absences: [
        { startDate: '2028-02-28', endDate: '2028-02-28', minutes: 90 },
        extra,
      ],
    },
    unchanged: false,
  })
})

it('uses the new daily hours when an override was abandoned or only reformatted', () => {
  const inherited = beginHours({
    revision: 7,
    standardDailyMinutes: 480,
    absences: [],
  })
  const latest = { ...base, revision: 8, dailyMinutes: 390 }
  for (const draft of [
    { ...inherited, daily: '5:15' },
    { ...beginHours(base), daily: '07:30' },
  ]) {
    expect(hoursRequest(reviewHours(draft, latest))).toEqual({
      body: { expectedRevision: 8, dailyMinutes: 390, absences: [previous] },
      unchanged: true,
    })
  }
})

it('retains both competing versions of an absence until the overlap is resolved', () => {
  const draft = {
    ...beginHours(base),
    daily: '05:30',
    periods: [away(0, previous.startDate, '2:30', previous.endDate)],
  }
  const latest = {
    ...base,
    revision: 8,
    dailyMinutes: 360,
    absences: [{ ...previous, minutes: 0 }],
  }
  const reviewed = reviewHours(draft, latest)
  expect(reviewed.daily).toBe('05:30')
  expect(reviewed.periods.map((row) => row.hours)).toEqual(['2:30', '0:00'])
  expect(hoursRequest(reviewed)).toEqual({
    problem: { reason: 'overlap', id: 1 },
  })
  expect(hoursRequest({ ...reviewed, periods: draft.periods })).toEqual({
    body: {
      expectedRevision: 8,
      dailyMinutes: 330,
      absences: [{ ...previous, minutes: 150 }],
    },
    unchanged: false,
  })
})

it('does not reinstate periods another person removed or duplicate an identical addition', () => {
  const edit = beginHours(base)
  const review = reviewHours(
    {
      ...edit,
      periods: [...edit.periods, away(1, extra.startDate, '0:00')],
      next: 2,
    },
    { ...base, revision: 9, absences: [extra] },
  )
  expect(hoursRequest(review)).toEqual({
    body: { expectedRevision: 9, dailyMinutes: 450, absences: [extra] },
    unchanged: true,
  })
})

it('distinguishes the revision refusal from invalid values, lost access and an unknown answer', () => {
  expect(hoursRefusal(409, 'stale_member_work_time_revision')).toBe('stale')
  expect(hoursRefusal(400, 'invalid_member_work_time')).toBe('invalid')
  expect(hoursRefusal(404, 'tenant_member_not_found')).toBe('gone')
  expect(hoursRefusal(403, 'tenant_admin_required')).toBe('forbidden')
  expect(hoursRefusal(409, 'invalid_member_work_time')).toBe('failed')
})
