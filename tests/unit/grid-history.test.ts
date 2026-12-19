import { expect, it } from 'vitest'
import {
  createHistory,
  historyKey,
  invertCells,
} from '../../packages/grid/src/history'
import type { GridCommit } from '../../packages/grid/src/types'

it('inverts each kind in order and keeps the original values for redo', () => {
  const person = { memberId: 'p', name: 'Pat' }
  const start = { year: 2024, month: 2, day: 29 }
  const cells: GridCommit['cells'] = [
    { kind: 'text', rowId: 'a', columnId: 'title', previous: 'A', value: 'B' },
    {
      kind: 'options-single',
      rowId: 'b',
      columnId: 'status',
      previous: null,
      value: 'A',
    },
    {
      kind: 'options-multiple',
      rowId: 'c',
      columnId: 'tags',
      previous: ['A'],
      value: ['B', 'A'],
    },
    {
      kind: 'person-single',
      rowId: 'd',
      columnId: 'owner',
      previous: person,
      value: null,
    },
    {
      kind: 'person-multiple',
      rowId: 'e',
      columnId: 'team',
      previous: [],
      value: [person],
    },
    {
      kind: 'dateRange',
      rowId: 'f',
      columnId: 'schedule',
      previous: { start },
      value: {},
    },
  ]
  const before = structuredClone(cells)
  const inverse = invertCells(cells)
  expect(cells).toEqual(before)
  expect(inverse).toEqual(
    before.map(({ value, previous, ...cell }) => ({
      ...cell,
      value: previous,
      previous: value,
    })),
  )
  expect(invertCells(inverse)).toEqual(cells)
})

it('returns entries in order and discards the redo branch after a write', () => {
  const history = createHistory<{ id: string }>()
  expect(history.undo()).toBeUndefined()
  expect(history.redo()).toBeUndefined()
  const first = { id: 'a' }
  const second = { id: 'b' }
  const third = { id: 'c' }
  history.record(first)
  history.record(second)
  expect(history.undo()).toBe(second)
  expect(history.undo()).toBe(first)
  expect(history.undo()).toBeUndefined()
  expect(history.redo()).toBe(first)
  history.record(third)
  expect(history.redo()).toBeUndefined()
  expect(history.undo()).toBe(third)
  expect(history.undo()).toBe(first)
  expect(history.redo()).toBe(first)
  expect(history.redo()).toBe(third)
  expect(history.redo()).toBeUndefined()
})

it('retains exactly the last 100 entries', () => {
  const history = createHistory<number>()
  for (let i = 0; i < 120; i++) history.record(i)
  for (let i = 119; i >= 20; i--) expect(history.undo()).toBe(i)
  expect(history.undo()).toBeUndefined()
  for (let i = 20; i < 120; i++) expect(history.redo()).toBe(i)
  expect(history.redo()).toBeUndefined()
})

it('reads the undo and redo keys of both platforms', () => {
  const none = {
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
  }
  const ctrl = { ...none, ctrlKey: true }
  expect(historyKey({ ...ctrl, key: 'z' })).toBe('undo')
  expect(historyKey({ ...none, metaKey: true, key: 'z' })).toBe('undo')
  expect(historyKey({ ...ctrl, shiftKey: true, key: 'Z' })).toBe('redo')
  expect(historyKey({ ...ctrl, key: 'y' })).toBe('redo')
  expect(historyKey({ ...ctrl, shiftKey: true, key: 'Y' })).toBeUndefined()
  expect(historyKey({ ...ctrl, altKey: true, key: 'z' })).toBeUndefined()
  expect(historyKey({ ...none, key: 'z' })).toBeUndefined()
})
