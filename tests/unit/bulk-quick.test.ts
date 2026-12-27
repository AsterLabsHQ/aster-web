import { expect, it, vi } from 'vitest'
import type { BatchPreview } from '../../domains/work-items/src/bulk/api'
import {
  background,
  changesIn,
  limits,
} from '../../domains/work-items/src/bulk/model'
import {
  assignment,
  changedSincePreview,
  immediate,
} from '../../domains/work-items/src/bulk/quick'
import { createSubmission } from '../../domains/work-items/src/bulk/submission'
import { describeType } from '../../domains/work-items/src/record/definition'
import { peopleOf } from '../../domains/work-items/src/record/members'
import { selections } from '../../domains/work-items/src/records/registry'
import { createPresence } from '../../packages/platform/src/presence'
import { createQueue } from '../../packages/platform/src/queue'
import { row, story } from './bulk-workflow-fixtures'

const me = 'maya'
const task = (id: string, assigneeIds: string[]) =>
  row(id, { typeId: 'task', assigneeIds })
const mine = task('mine', [me])
const shared = task('shared', [me, 'alex'])
const free = task('free', [])
const input = assignment([mine, shared, free], me, 7)
const preview: BatchPreview = {
  configRevision: 7,
  previewHash: 'f'.repeat(64),
  canApply: true,
  items: [
    { id: shared.id, allowed: true },
    { id: free.id, allowed: true },
  ],
}

it('registers only the two shortcuts and leaves all other selections on review', () => {
  expect(
    selections
      .filter((command) => command.prepare)
      .map((command) => command.id),
  ).toEqual(['done', 'mine'])
  expect(
    selections
      .filter((command) => !command.prepare)
      .map((command) => command.id),
  ).toEqual([
    'update',
    'status',
    'node',
    'archive',
    'restore',
    'recover',
    'delete',
  ])
})

it('does not need write access to an unchanged owner or a completed item', () => {
  const schema = {
    ...describeType(
      { ...story, isTask: true },
      { owner: 'Assignee', schedule: 'Schedule', estimate: 'Hours' },
      false,
    ),
    people: peopleOf([], me),
    kind: 'Task',
  }
  const writable = { ...free, actions: { ...free.actions, update: true } }
  const owner = selections.find((command) => command.id === 'mine')
  const finish = selections.find((command) => command.id === 'done')
  const source = 'list'
  expect(owner?.offered({ source, rows: [writable, mine], schema })).toBe(true)
  expect(owner?.offered({ source, rows: [writable, shared], schema })).toBe(
    false,
  )
  expect(
    finish?.offered({
      source,
      rows: [
        writable,
        { ...mine, statusCategory: 'done', batchAllowed: false },
      ],
      schema,
    }),
  ).toBe(true)
  expect(
    finish?.offered({
      source,
      rows: [
        writable,
        { ...mine, targets: [{ status: 'resolved', allowed: true }] },
      ],
      schema,
    }),
  ).toBe(true)
  expect(
    finish?.offered({
      source,
      rows: [
        writable,
        { ...mine, targets: [{ status: 'review', allowed: true }] },
      ],
      schema,
    }),
  ).toBe(false)
})

it('skips exact matches and preserves the revision and other fields of each task', () => {
  expect(input).toEqual({
    action: 'update',
    expectedConfigRevision: 7,
    items: [
      { id: shared.id, revision: shared.revision, assigneeIds: [me] },
      { id: free.id, revision: free.revision, assigneeIds: [me] },
    ],
  })
  expect(assignment([mine], me, 7).items).toEqual([])
  expect(shared.assigneeIds).toEqual([me, 'alex'])
  expect(immediate(preview)).toBe(true)
  expect(changesIn(preview)).toEqual(new Set(['shared', 'free']))
})

it('counts the changes that need a preview at the direct request boundary', () => {
  const rows = Array.from({ length: 500 }, (_, i) => task(String(i), []))
  expect(limits(assignment([...rows, mine], me, 7))).toBeUndefined()
  const large = assignment([...rows, mine, shared], me, 7)
  expect(limits(large)).toBe('background')
  expect(background(large)).toEqual({
    action: 'update',
    expectedConfigRevision: 7,
    assigneeIds: [me],
    items: [...rows, shared].map(({ id, revision }) => ({ id, revision })),
  })
})

it('requires permission, a hash and confirmation of an archive on entry', () => {
  const denied = {
    ...preview,
    canApply: false,
    items: [{ id: free.id, allowed: false, code: 'record_frozen' }],
  }
  expect(immediate(denied)).toBe(false)
  expect(immediate({ ...denied, canApply: true })).toBe(false)
  expect(
    immediate({ canApply: true, items: preview.items, configRevision: 7 }),
  ).toBe(false)
  expect(
    immediate({
      ...preview,
      items: [{ id: free.id, allowed: true, willArchive: true }],
    }),
  ).toBe(false)
  expect(changesIn(denied).size).toBe(0)
})

it('reserves one write even before the queue starts and does not automatically repeat a refusal', async () => {
  const queue = createQueue()
  const submit = createSubmission()
  const present = () => true
  const write = vi.fn(() => Promise.resolve('invalid_record_batch_preview'))
  const first = submit(queue, present, write)
  expect(submit(queue, present, write)).toBeUndefined()
  expect(write).not.toHaveBeenCalled()
  const refusal = await first
  expect(write).toHaveBeenCalledOnce()
  expect(changedSincePreview(refusal)).toBe(true)
  expect(changedSincePreview('stale_revision')).toBe(true)
  expect(changedSincePreview('stale_config_revision')).toBe(true)
  expect(changedSincePreview('forbidden')).toBe(false)
  const confirm = vi.fn(() => Promise.resolve(undefined))
  await submit(queue, present, confirm)
  expect(submit(queue, present, confirm)).toBeUndefined()
  expect(confirm).toHaveBeenCalledOnce()
  expect(write).toHaveBeenCalledOnce()
})

it('drops a late preview and cancels an accepted preview still waiting in the write queue', async () => {
  const queue = createQueue()
  const page = createPresence()
  const exit = page.enter()
  const waiting = createSubmission()
  const late = createSubmission()
  const write = vi.fn(() => Promise.resolve(undefined))
  const previewReady = waiting(queue, page.isPresent, write)
  exit()
  expect(late(queue, page.isPresent, write)).toBeUndefined()
  await previewReady
  expect(write).not.toHaveBeenCalled()
})
