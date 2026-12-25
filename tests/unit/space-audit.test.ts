import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it } from 'vitest'
import {
  dateRangeToBounds,
  groupAuditByDay,
} from '../../domains/spaces/src/audit/dates'
import {
  auditEventTypes,
  eventHasDetails,
  eventMessage,
  subjectOf,
} from '../../domains/spaces/src/audit/events'
import type { SpaceAuditEntry } from '../../domains/spaces/src/data/audit'

const en = JSON.parse(
  readFileSync('packages/i18n/src/texts/spaces/en.json', 'utf8'),
) as Record<string, string>
const zh = JSON.parse(
  readFileSync('packages/i18n/src/texts/spaces/zh-CN.json', 'utf8'),
) as Record<string, string>

it('maps every listed audit event type to a distinct translated message and falls back for unknown types', () => {
  const seen = new Set<string>()
  for (const type of auditEventTypes) {
    const key = eventMessage(type)
    expect(key, type).not.toBe('spaceAuditOther')
    expect(key.startsWith('spaceAudit'), type).toBe(true)
    expect(seen.has(key), `${type} -> ${key}`).toBe(false)
    seen.add(key)
    expect(en[key]?.trim(), `en:${key}`).toBeTruthy()
    expect(zh[key]?.trim(), `zh:${key}`).toBeTruthy()
  }
  expect(auditEventTypes).toHaveLength(31)

  for (const unknown of ['space.unknown_future_event', 'custom.change', '']) {
    const key = eventMessage(unknown)
    expect(key).toBe('spaceAuditOther')
    expect(en[key]).not.toContain(unknown || 'space.')
    expect(zh[key]).not.toContain(unknown || 'space.')
  }
})

it('offers details only where the server records some', () => {
  const detailed = [
    'space.settings_updated',
    'space.membership_updated',
    'space.access_policy_updated',
    'space.user_group_created',
    'space.user_group_updated',
    'space.access_request_decided',
  ]
  expect(auditEventTypes.filter(eventHasDetails)).toEqual(detailed)
  expect(eventHasDetails('space.other')).toBe(false)
})

it('names the member or project of an entry when this space knows it', () => {
  const members = new Map([['liam', 'Liam Chen']])
  const projects = new Map([['apollo', 'Apollo']])
  const about = (type: string, id: string) =>
    subjectOf(
      {
        id: 'e1',
        type: 'space.other',
        occurredAt: '2026-12-20T10:00:00Z',
        actor: { kind: 'system' },
        resource: { type, id },
      },
      members,
      projects,
    )
  expect(about('space_member', 'liam')).toBe('Liam Chen')
  expect(about('space_member', 'gone')).toBeUndefined()
  expect(about('project_lifecycle', 'apollo')).toBe('Apollo')
  expect(about('project_lifecycle', 'hidden')).toBeUndefined()
  expect(about('space_settings', 'liam')).toBeUndefined()
})

describe('the bounds of a range of days', () => {
  const zone = process.env.TZ
  afterEach(() => {
    if (zone === undefined) delete process.env.TZ
    else process.env.TZ = zone
  })
  const day = (year: number, month: number, date: number) => ({
    year,
    month,
    day: date,
  })

  it('leaves out an open end', () => {
    process.env.TZ = 'UTC'
    expect(dateRangeToBounds(undefined, undefined)).toEqual({})
    expect(dateRangeToBounds(day(2026, 6, 15), undefined)).toEqual({
      from: '2026-06-15T00:00:00.000Z',
    })
    expect(dateRangeToBounds(undefined, day(2026, 6, 15))).toEqual({
      to: '2026-06-16T00:00:00.000Z',
    })
  })

  it.each([
    ['UTC', day(2024, 2, 29), '2024-02-29T00:00', '2024-03-01T00:00'],
    [
      'Asia/Shanghai',
      day(2026, 12, 31),
      '2026-12-30T16:00',
      '2026-12-31T16:00',
    ],
    // Days of 23 and 25 hours, and one whose midnight does not exist.
    [
      'America/New_York',
      day(2026, 3, 8),
      '2026-03-08T05:00',
      '2026-03-09T04:00',
    ],
    [
      'Europe/Berlin',
      day(2026, 10, 25),
      '2026-10-24T22:00',
      '2026-10-25T23:00',
    ],
    ['America/Havana', day(2026, 3, 8), '2026-03-08T05:00', '2026-03-09T04:00'],
  ])('covers the whole day in %s', (name, date, from, to) => {
    process.env.TZ = name
    expect(dateRangeToBounds(date, date)).toEqual({
      from: `${from}:00.000Z`,
      to: `${to}:00.000Z`,
    })
  })
})

it('groups audit entries by local day as today, yesterday, and calendar dates', () => {
  const at = (
    id: string,
    year: number,
    month: number,
    day: number,
    hour: number,
  ): SpaceAuditEntry => ({
    id,
    type: 'space.settings_updated',
    occurredAt: new Date(year, month - 1, day, hour, 0, 0, 0).toISOString(),
    actor: { kind: 'system' },
  })
  const groups = groupAuditByDay(
    [
      at('e1', 2027, 1, 1, 18),
      at('e2', 2027, 1, 1, 9),
      at('e3', 2026, 12, 31, 22),
      at('e4', 2026, 12, 29, 10),
    ],
    { year: 2027, month: 1, day: 1 },
  )
  expect(
    groups.map((group) => [
      group.kind,
      group.key,
      group.items.map((item) => item.id),
    ]),
  ).toEqual([
    ['today', '2027-01-01', ['e1', 'e2']],
    ['yesterday', '2026-12-31', ['e3']],
    ['date', '2026-12-29', ['e4']],
  ])
})
