import { expect, it } from 'vitest'
import { workTimeRefusal } from '../../domains/work-items/src/work-time/api'
import {
  addMinutes,
  entriesOf,
  hoursInputOf,
  minutesOf,
  parseHoursToMinutes,
  splitMinutes,
} from '../../domains/work-items/src/work-time/duration'

it('converts decimal hours to rounded minutes within one day', () => {
  expect(parseHoursToMinutes('1.5')).toBe(90)
  expect(parseHoursToMinutes('0.25')).toBe(15)
  expect(parseHoursToMinutes('0.01')).toBe(1)
  expect(parseHoursToMinutes('24')).toBe(1440)
  expect(parseHoursToMinutes('  2.5  ')).toBe(150)

  for (const invalid of ['', ' ', '0', '24.01', '25', '-1', '1.234', 'abc'])
    expect(parseHoursToMinutes(invalid), invalid).toBeUndefined()

  for (let minutes = 1; minutes <= 1440; minutes++) {
    const hoursText = hoursInputOf(minutes)
    expect(parseHoursToMinutes(hoursText), String(minutes)).toBe(minutes)
  }
})

it('splits minutes into hours and minutes', () => {
  expect(splitMinutes(0)).toEqual({ hours: 0, minutes: 0 })
  expect(splitMinutes(45)).toEqual({ hours: 0, minutes: 45 })
  expect(splitMinutes(390)).toEqual({ hours: 6, minutes: 30 })
})

it('shows each entry once, the newest day first', () => {
  const a = { id: 'a', workDate: '2026-12-21', minutes: 30, revision: 1 }
  const b = { id: 'b', workDate: '2026-12-20', minutes: 60, revision: 1 }
  const c = { id: 'c', workDate: '2026-12-20', minutes: 90, revision: 1 }
  // It moved to an earlier day after the first page was read.
  const moved = { ...a, workDate: '2026-12-01', revision: 2 }
  expect(entriesOf([{ items: [b, a, c] }])).toEqual([a, c, b])
  expect(entriesOf([{ items: [a, c, b] }, { items: [moved] }])).toEqual([
    c,
    b,
    moved,
  ])
  expect(entriesOf([{ items: [moved] }, { items: [a] }])).toEqual([moved])
})

it('counts what was logged on the item, not on its nodes', () => {
  const entry = { id: 'a', workDate: '2026-12-21', minutes: 30, revision: 1 }
  expect(minutesOf(entry)).toBe(30)
  expect(minutesOf({ ...entry, nodeId: 'plan' })).toBe(0)
  expect(minutesOf(undefined)).toBe(0)
})

it('adds minutes to the own total and that of the team', () => {
  const liam = { memberId: 'liam', totalMinutes: 60 }
  const first = addMinutes({ totalMinutes: 60, groups: [liam] }, 'maya', 30)
  expect(first).toEqual({
    totalMinutes: 90,
    groups: [liam, { memberId: 'maya', totalMinutes: 30 }],
  })
  expect(addMinutes(first, 'maya', -10)).toEqual({
    totalMinutes: 80,
    groups: [liam, { memberId: 'maya', totalMinutes: 20 }],
  })
  expect(addMinutes(null, 'maya', 30)).toBeNull()
})

it('maps work time HTTP refusals explicitly', () => {
  expect(workTimeRefusal(403, 'work_time_tracking_disabled')).toBe('disabled')
  expect(workTimeRefusal(403, 'other')).toBe('forbidden')
  expect(workTimeRefusal(404, 'not_found')).toBe('gone')
  expect(workTimeRefusal(409, 'work_time_daily_limit_exceeded')).toBe(
    'dailyLimit',
  )
  expect(workTimeRefusal(409, 'work_time_entry_voided')).toBe('voided')
  expect(workTimeRefusal(409, 'idempotency_conflict')).toBe('failed')
  expect(workTimeRefusal(409, 'stale_work_time_entry_revision')).toBe('stale')
  expect(workTimeRefusal(409, 'record_archived')).toBe('gone')
  expect(workTimeRefusal(409, 'other')).toBe('failed')
  expect(workTimeRefusal(500, 'internal')).toBe('failed')
})
