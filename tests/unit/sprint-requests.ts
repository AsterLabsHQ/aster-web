import { expect } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import { connectSprints } from '@aster/transport/sprints'
import { recordId } from '../browser/records'
import { items, nextId, report, sprints } from '../browser/sprints'

const revision = 'a'.repeat(64)
const moved = { moved: [items[0]?.id], skipped: [], revision, remaining: 3 }

export const sprintAnswers: readonly (readonly [string, unknown])[] = [
  ['listProjectSprints', { items: sprints, nextCursor: 'more' }],
  ['getSprintReport', report],
  ['moveSprintItems', moved],
]
export const sprintQueries = new Map([
  [
    'listProjectSprints',
    [
      ['limit', '50'],
      ['cursor', 'a+b'],
      ['state', 'planned'],
      ['typeId', 'sprint'],
    ],
  ],
  ['getSprintReport', [['includeDailyTrend', 'true']]],
])

export async function callSprints(token: Token, signal: Cancellation) {
  const api = connectSprints(token)
  const place = { projectId: 'apollo', recordId }
  const page = await api.listSprints(
    'apollo',
    { cursor: 'a+b', state: 'planned', typeId: 'sprint' },
    signal,
  )
  expect(page.nextCursor).toBe('more')
  expect(page.items.map(({ id, state }) => ({ id, state }))).toEqual(
    sprints.map(({ id, state }) => ({ id, state })),
  )
  const read = await api.readReport(place, signal)
  expect(read).toMatchObject({
    committed: report.committed,
    items: items.map(({ id, scope }) => ({ id, scope })),
    dailyTrend: report.dailyTrend,
  })
  expect(
    await api.moveItems(place, { revision, targetSprintId: nextId }),
  ).toEqual(moved)
}
