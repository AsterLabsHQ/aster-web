import { expect, test } from 'vitest'
import { finishTogether } from '../../domains/work-items/src/bulk/workflow/finish'
import {
  groupsOf,
  type Pinned,
} from '../../domains/work-items/src/bulk/workflow/groups'
import {
  close,
  confirm,
  nodeRow,
  review,
  row,
  story,
  workflow,
} from './bulk-workflow-fixtures'

const fixed = { id: 'fixed', name: 'Fixed', category: 'done' } as const
const first = { row: row('first') }
const current = { id: 'main', statuses: workflow.statuses }

function finish(...items: Pinned[]) {
  return finishTogether(groupsOf('done', items, story, 'me', []), story, 19)
}

test('Mark done sends only unfinished rows that share a single finish', () => {
  const completed = row('old', {
    statusCategory: 'done',
    status: 'retired',
    batchAllowed: false,
    targets: [],
  })
  const result = finish(
    first,
    { row: completed },
    { row: row('last'), current },
  )
  expect(result?.input).toEqual({
    action: 'status',
    expectedConfigRevision: 19,
    items: [
      { id: 'first', revision: 'revision-first', status: 'closed' },
      { id: 'last', revision: 'revision-last', status: 'closed' },
    ],
  })
  expect(result?.forceReview).toBe(false)
  expect(result?.plan.selected.map(({ group }) => group.stays)).toEqual([
    undefined,
    'bulkFlowDone',
    undefined,
  ])
  expect(completed.status).toBe('retired')
})

test('a form on any step needs the editor even when nobody must fill it', () => {
  const last = row('last', { targets: [{ ...close, hasForm: true }] })
  const form = { name: 'Notes', fields: [] }
  const record = {
    ...last,
    workflow,
    flowTransitions: [{ from: 'open', to: 'closed', form }],
  }
  expect(finish(first, { row: last, record })).toBeUndefined()
})

test('a choice of finishes or different workflow destinations needs a decision', () => {
  const resolve = { status: fixed.id, allowed: true }
  const flow = { id: 'support', statuses: [...workflow.statuses, fixed] }
  const choices = row('choice', { targets: [close, resolve] })
  expect(finish({ row: choices, current: flow })).toBeUndefined()
  const last = row('last', { targets: [resolve] })
  expect(finish(first, { row: last, current: flow })).toBeUndefined()
  const other = {
    id: 'retired',
    statuses: [{ ...fixed, id: close.status }],
  }
  expect(finish(first, { row: row('other'), current: other })).toBeUndefined()
})

test('a refused step, an unavailable group or an individual conclusion cannot be skipped', () => {
  const denied = row('denied', { batchAllowed: false })
  const missing = row('missing', { targets: [review] })
  const node = nodeRow('node', [{ ...confirm, requiresConclusion: true }])
  for (const item of [denied, missing, node]) {
    expect(finish(first, { row: item, current })).toBeUndefined()
  }
  expect(finish(first, { row: missing })).toBeUndefined()
})

test('a status ID in the default workflow may still be nonterminal in another workflow', () => {
  const other = {
    id: 'other',
    statuses: [
      { id: close.status, name: 'Awaiting sign-off', category: 'in_progress' },
    ],
  } as const
  expect(finish({ ...first, current: other })).toBeUndefined()
})

test('a finish that archives one of the items goes to review with its prepared request', () => {
  const item = row('later', { targets: [{ ...close, willArchive: true }] })
  const result = finish(first, { row: item })
  expect(result?.forceReview).toBe(true)
  expect(result?.input.items).toEqual([
    { id: 'first', revision: 'revision-first', status: 'closed' },
    { id: 'later', revision: 'revision-later', status: 'closed' },
  ])
})
