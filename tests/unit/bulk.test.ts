import { expect, test } from 'vitest'
import type {
  BatchInput,
  BatchPreview,
} from '../../domains/work-items/src/bulk/api'
import {
  background,
  changesIn,
  editInput,
  fieldName,
  fixedSelection,
  inverse,
  limits,
  reviewOrder,
} from '../../domains/work-items/src/bulk/model'
import { reasonMessage } from '../../domains/work-items/src/bulk/reason'
import { selectedRows } from '../../domains/work-items/src/records/selection'
import type {
  RecordRow,
  RecordType,
} from '../../domains/work-items/src/record/api'
import { task } from '../../domains/work-items/src/record/definition'
import { textValue } from '../../domains/work-items/src/values'

const type: RecordType = {
  id: 'task',
  name: 'Task',
  isTask: true,
  fields: [{ id: 'note', name: 'Note', kind: 'text' }],
}
function row(id: string, estimateMinutes: number): RecordRow {
  return {
    id,
    revision: 'rev-' + id,
    title: 'Task ' + id,
    typeId: type.id,
    status: 'open',
    statusName: 'Open',
    statusCategory: 'todo',
    createdAt: '2026-12-01T09:30:00Z',
    values: { note: 'Previous' },
    assigneeIds: ['maya'],
    canEdit: true,
    actions: { update: true, batchUpdate: true, transition: true },
    writableFieldIds: ['note'],
    batchAllowed: true,
    targets: [],
    schedule: {
      startDate: '2026-12-03',
      dueDate: '2026-12-04',
      estimateMinutes,
    },
  }
}
const a = row('a', 25),
  b = row('b', 85)
const items = [
  { id: 'a', revision: 'rev-a' },
  { id: 'b', revision: 'rev-b' },
]
const expectedConfigRevision = 7

test('a selection is fixed at the answered result, including saved view revision', () => {
  const answer = { items, configRevision: 7, viewRevision: 'current', total: 2 }
  const fixed = fixedSelection(answer, 2, 'current')
  expect(fixed).toEqual(
    new Map([
      ['a', 'rev-a'],
      ['b', 'rev-b'],
    ]),
  )
  expect(fixedSelection(answer, 2, 'earlier')).toBe('bulkChangedElsewhere')
  expect(fixedSelection(answer, 3, 'current')).toBe('bulkChangedElsewhere')
  expect(fixedSelection({ ...answer, total: 5001 }, 5001, 'current')).toBe(
    'bulkTooMany',
  )
})

test('unloaded selections follow the exact lane keys and deduplicate cards in several groups', async () => {
  const sections = [
    { id: 'first-lane', total: 1 },
    { id: 'second-lane', total: 2 },
  ]
  const visits: unknown[] = []
  const windows = {
    sections,
    total: 2,
    visible: () => undefined,
    get: () => undefined,
    rowAt: () => undefined,
    range: (start: number, end: number, id?: string) => {
      visits.push([start, end, id])
      return Promise.resolve(id === 'first-lane' ? [a] : [a, b])
    },
  }
  const selection = { mode: 'some', ids: new Set(['b', 'a']) } as const
  expect(await selectedRows(windows, selection)).toEqual([a, b])
  expect(visits).toEqual([
    [0, 1, 'first-lane'],
    [0, 2, 'second-lane'],
  ])
  await expect(
    selectedRows({ ...windows, range: () => Promise.resolve([a]) }, selection),
  ).rejects.toThrow('RECORDS_SELECTION_CHANGED')
})

test('clearing dates preserves the individual minutes and leaves assignees alone', () => {
  const input = editInput(
    type,
    [a, b],
    7,
    new Map([
      [task.schedule, undefined],
      ['field/note', textValue('Hello')],
    ]),
  )
  expect(input).toEqual({
    action: 'update',
    expectedConfigRevision,
    items: [
      {
        ...items[0],
        schedule: { estimateMinutes: 25 },
        values: { note: 'Hello' },
      },
      {
        ...items[1],
        schedule: { estimateMinutes: 85 },
        values: { note: 'Hello' },
      },
    ],
  })
  if (!input) throw Error('MISSING_UPDATE')
  expect(background(input)).toBeUndefined()
  expect(a.schedule?.startDate).toBe('2026-12-03')
  expect(b.values).toEqual({ note: 'Previous' })
})

test('explicit clearing is different from omission, new estimates preserve dates', () => {
  const input = editInput(
    type,
    [a, b],
    7,
    new Map([
      [task.estimate, textValue('1.25')],
      ['field/note', undefined],
      [task.owner, undefined],
    ]),
  )
  if (!input) throw Error('MISSING_UPDATE')
  expect(background(input)).toEqual({
    action: 'update',
    expectedConfigRevision,
    items,
    values: { note: null },
    assigneeIds: [],
    schedule: {
      startDate: '2026-12-03',
      dueDate: '2026-12-04',
      estimateMinutes: 75,
    },
  })
  expect(editInput(type, [a], 7, new Map())).toBeUndefined()
  expect(
    editInput(
      type,
      [a],
      7,
      new Map([
        ['field/removed', undefined],
        [task.owner, undefined],
      ]),
    ),
  ).toBeUndefined()
})

test('only a common change can start a job past the direct limit', () => {
  const many = Array.from({ length: 501 }, (_, index) => ({
    id: String(index),
    revision: 'r',
    status: 'closed',
  }))
  const update = {
    action: 'update',
    items: many,
    expectedConfigRevision,
    assigneeIds: ['maya'],
  } as const
  expect(limits({ ...update, items: many.slice(1) })).toBeUndefined()
  expect(limits(update)).toBe('background')
  const step = {
    action: 'status',
    items: many.slice(0, 51),
    expectedConfigRevision,
  } as const
  expect(limits({ ...step, items: step.items.slice(1) })).toBeUndefined()
  expect(limits(step)).toBe('background')
  expect(background(step)).toMatchObject({
    action: 'transition',
    status: 'closed',
    items: [...step.items.map(({ id, revision }) => ({ id, revision }))],
  })
  expect(
    background({
      ...step,
      items: [...step.items, { id: 'extra', revision: 'r', status: 'done' }],
    }),
  ).toBeUndefined()
  expect(limits({ ...step, action: 'restore' })).toBe('bulkDirectOnly')
  expect(limits({ ...step, action: 'recover' })).toBe('bulkDirectOnly')
  expect(
    limits({
      ...step,
      action: 'delete',
      items: Array.from({ length: 5001 }, () => a),
    }),
  ).toBe('bulkTooMany')
})

test('review puts refusals before dependencies without changing the selection', () => {
  const selected = [
    ...items,
    { id: 'blocked', revision: 'r' },
    { id: 'same', revision: 'r' },
  ]
  const review = reviewOrder(selected, {
    canApply: false,
    configRevision: 7,
    executionOrder: ['b', 'a'],
    items: [
      { id: 'a', allowed: true },
      { id: 'b', allowed: true },
      { id: 'blocked', allowed: false, code: 'record_has_active_children' },
      { id: 'same', allowed: true, willChange: false },
    ],
  })
  expect(review.rows.map((item) => item.id)).toEqual([
    'blocked',
    'b',
    'a',
    'same',
  ])
  expect(review.positions.get('b')).toBe(0)
  expect(review.decisions.get('blocked')?.code).toBe(
    'record_has_active_children',
  )
  expect(reviewOrder(selected, undefined).rows.map((item) => item.id)).toEqual([
    'a',
    'b',
    'blocked',
    'same',
  ])
})

test('a refused preview changes nothing and only server-confirmed revisions allow undo', () => {
  const input: BatchInput = { action: 'archive', expectedConfigRevision, items }
  const preview: BatchPreview = {
    canApply: true,
    configRevision: 7,
    executionOrder: ['b'],
    items: [
      { id: 'a', allowed: true, willChange: false },
      { id: 'b', allowed: true, willChange: true },
    ],
  }
  expect(changesIn({ ...preview, canApply: false })).toEqual(new Set())
  expect(changesIn(preview)).toEqual(new Set(['b']))
  const receipt = { items: [{ id: 'b', revision: 'after' }] }
  expect(inverse(input, preview, receipt)).toEqual({
    ...receipt,
    expectedConfigRevision,
    action: 'restore',
  })
  expect(inverse({ ...input, action: 'delete' }, preview, receipt)).toEqual({
    ...receipt,
    expectedConfigRevision,
    action: 'recover',
  })
  expect(inverse(input, preview, { items: [{ id: 'b' }] })).toBeUndefined()
  expect(
    inverse({ ...input, action: 'restore' }, preview, receipt),
  ).toBeUndefined()
})

test('refusals identify fields by name and distinguish conflicts from dependencies', () => {
  expect(
    fieldName({ fieldId: 'note' }, [{ id: 'field/note', name: 'Note' }]),
  ).toBe('Note')
  expect(
    fieldName({ property: 'title' }, [{ id: task.schedule, name: 'Schedule' }]),
  ).toBeUndefined()
  expect(reasonMessage('stale_revision')).toBe('bulkConflict')
  expect(reasonMessage('invalid_record_batch_preview')).toBe('bulkConflict')
  expect(reasonMessage('record_has_active_children')).toBe('bulkChildren')
  expect(reasonMessage('field_write_forbidden')).toBe('bulkLocked')
  expect(reasonMessage('SERVER_ONLY')).toBe('bulkRefused')
})
