import { expect, it } from 'vitest'
import type { Notification } from '../../domains/inbox/src/api'
import { byDay } from '../../domains/inbox/src/days'

const at = (id: string, ...time: [number, number, number, number]) =>
  ({
    id,
    kind: 'agent_completed',
    mergeCount: 1,
    latestAt: new Date(...time).toISOString(),
  }) satisfies Notification
const named = (items: Notification[], today: [number, number, number]) => {
  const [year, month, day] = today
  return byDay(items, { year, month, day }).map(({ name, items: found }) => [
    name,
    ...found.map(({ id }) => id),
  ])
}

it('puts the messages below the day of the person', () => {
  const items = [
    at('late', 2027, 0, 1, 23),
    at('early', 2027, 0, 1, 0),
    at('before', 2026, 11, 31, 23),
    at('old', 2026, 11, 30, 23),
  ]
  expect(named(items, [2027, 1, 1])).toEqual([
    ['today', 'late', 'early'],
    ['yesterday', 'before'],
    ['earlier', 'old'],
  ])
  // A clock that is behind the server knows no tomorrow.
  expect(named(items.slice(0, 1), [2026, 12, 31])).toEqual([['today', 'late']])
  expect(named([], [2027, 1, 1])).toEqual([])
})
