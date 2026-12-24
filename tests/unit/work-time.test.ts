import { expect, it } from 'vitest'
import { workTimeRefusal } from '../../domains/work-items/src/work-time/api'
import {
  hoursInputOf,
  insertEntry,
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

it('splits minutes and keeps entries newest first', () => {
  expect(splitMinutes(0)).toEqual({ hours: 0, minutes: 0 })
  expect(splitMinutes(45)).toEqual({ hours: 0, minutes: 45 })
  expect(splitMinutes(390)).toEqual({ hours: 6, minutes: 30 })

  const a = { id: 'b', workDate: '2026-12-20', minutes: 60, revision: 1 }
  const b = { id: 'a', workDate: '2026-12-21', minutes: 30, revision: 1 }
  const c = { id: 'c', workDate: '2026-12-20', minutes: 90, revision: 1 }
  const list = insertEntry(insertEntry([a], b), c)
  expect(list.map((one) => one.id)).toEqual(['a', 'c', 'b'])
  expect(
    insertEntry(list, { ...c, minutes: 120, revision: 2 }).map((one) => ({
      id: one.id,
      minutes: one.minutes,
    })),
  ).toEqual([
    { id: 'a', minutes: 30 },
    { id: 'c', minutes: 120 },
    { id: 'b', minutes: 60 },
  ])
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
  expect(workTimeRefusal(500, 'internal')).toBe('failed')
})
