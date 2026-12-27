import { expect, it } from 'vitest'
import { calendarRefusal } from '../../apps/web/src/server/calendar-refusal'
import type { Published } from '../../domains/organization/src/work-calendar/api'
import {
  calendarDraft,
  calendarRequest,
  monthRequest,
  reviewCalendar,
  ruleInput,
} from '../../domains/organization/src/work-calendar/form'

const off = { date: '2028-02-29', working: false }
const extra = {
  ...off,
  working: true,
  repeatEveryDays: 7,
  untilDate: '2028-05-30',
}
const calendar: Published = {
  revision: 0,
  canEdit: true,
  workingWeekdays: [1, 2, 3, 4, 5],
  standardDailyMinutes: 480,
  dailyWorkTimeLimitMinutes: 600,
  holidayRegion: 'CN',
  rules: [off, extra],
}
const draft = calendarDraft(calendar)
const unchanged = {
  revision: 0,
  workingWeekdays: [1, 2, 3, 4, 5],
  holidayRegion: 'CN',
  rules: [off, extra],
}

it('keeps unchanged durations by omission and clears the cap, region and rules explicitly', () => {
  expect(calendarRequest(calendar, draft)).toEqual({
    changed: false,
    body: unchanged,
  })
  expect(calendarRequest(calendar, { ...draft, standard: '7:45' })).toEqual({
    changed: true,
    body: { ...unchanged, standardDailyMinutes: 465 },
  })
  expect(
    calendarRequest(calendar, {
      ...draft,
      limit: '0:00',
      region: '',
      entries: [],
    }),
  ).toEqual({
    changed: true,
    body: {
      ...unchanged,
      dailyWorkTimeLimitMinutes: 0,
      holidayRegion: '',
      rules: [],
    },
  })
  const defaults = {
    revision: 0,
    standardDailyMinutes: 480,
    workingWeekdays: [5],
  }
  expect(
    calendarRequest(defaults, { ...calendarDraft(defaults), limit: '24:00' })
      ?.body,
  ).toEqual({
    ...unchanged,
    workingWeekdays: [5],
    holidayRegion: '',
    rules: [],
    dailyWorkTimeLimitMinutes: 1440,
  })
})

it('sends the same ordered rule list to a leap-month preview without editor keys', () => {
  const moved = { ...draft, entries: draft.entries.toReversed() }
  const request = calendarRequest(calendar, moved)
  if (!request) throw Error('Expected a valid calendar')
  expect(request.changed).toBe(true)
  expect(monthRequest(request.body, { year: 2028, month: 2, day: 11 })).toEqual(
    {
      startDate: '2028-02-01',
      endDate: '2028-02-29',
      calendar: { ...unchanged, rules: [extra, off] },
    },
  )
  expect(calendarRequest(calendar, draft)?.body).toEqual(unchanged)
})

it('blocks an empty week and invalid hours and checks the inclusive end of a repeat', () => {
  for (const patch of [
    { weekdays: [] },
    { standard: '0:00' },
    { limit: '24:01' },
    { limit: '7:60' },
    { standard: '7.5' },
  ])
    expect(calendarRequest(calendar, { ...draft, ...patch })).toBeUndefined()
  const date = { year: 2028, month: 2, day: 29 }
  expect(ruleInput(undefined, true, '', undefined)).toBe('start')
  expect(ruleInput(date, false, '', undefined)).toEqual(off)
  expect(ruleInput(date, true, '', date)).toBe('repeat')
  for (const interval of ['0', '367', '1.5', '-1'])
    expect(ruleInput(date, true, interval, undefined)).toBe('repeat')
  expect(ruleInput(date, true, '366', { ...date, day: 28 })).toBe('order')
  expect(ruleInput(date, true, '366', date)).toEqual({
    date: off.date,
    working: true,
    repeatEveryDays: 366,
    untilDate: off.date,
  })
})

it('keeps deliberate edits on conflict and takes untouched days, limits and rules from the new revision', () => {
  const latest = {
    ...calendar,
    revision: 9,
    standardDailyMinutes: 420,
    dailyWorkTimeLimitMinutes: 540,
    workingWeekdays: [1, 2, 3, 4, 5, 7],
    holidayRegion: 'CN-HK',
    rules: [extra],
  }
  const edited = { ...draft, standard: '7:30', weekdays: [1, 2, 3, 4] }
  const reviewed = reviewCalendar(calendar, edited, latest)
  expect(reviewed.limit).toBe('9:00')
  expect(calendarRequest(latest, reviewed)?.body).toEqual({
    revision: 9,
    standardDailyMinutes: 450,
    workingWeekdays: [1, 2, 3, 4, 7],
    holidayRegion: 'CN-HK',
    rules: [extra],
  })
  const ordered = reviewCalendar(
    calendar,
    { ...draft, region: '', entries: draft.entries.toReversed() },
    latest,
  )
  expect(calendarRequest(latest, ordered)?.body).toEqual({
    revision: 9,
    workingWeekdays: latest.workingWeekdays,
    holidayRegion: '',
    rules: [extra, off],
  })
  expect(calendar.rules).toEqual([off, extra])
})

it('only treats the work calendar revision conflict as a reason to reload and review', () => {
  expect(calendarRefusal(409, 'stale_work_calendar_revision')).toBe('stale')
  expect(calendarRefusal(409, 'stale_member_work_time_revision')).toBe('failed')
  expect(calendarRefusal(400, 'invalid_work_calendar_range')).toBe('invalid')
  expect(calendarRefusal(400, 'invalid_work_calendar')).toBe('invalid')
  expect(calendarRefusal(403, 'tenant_admin_required')).toBe('forbidden')
  expect(calendarRefusal(500, 'invalid_work_calendar')).toBe('failed')
})
