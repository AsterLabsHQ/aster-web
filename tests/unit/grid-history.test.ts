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

type History<Entry> = ReturnType<typeof createHistory<Entry>>

// Runs one step that the server accepts, and tells which entry it was.
async function step<Entry>(
  history: History<Entry>,
  direction: 'undo' | 'redo',
) {
  let found: Entry | undefined
  await history.replay(direction, (entry) => {
    found = entry
    return true
  })
  return found
}

it('returns entries in order and discards the redo branch after a write', async () => {
  const history = createHistory<{ id: string }>()
  expect(await step(history, 'undo')).toBeUndefined()
  expect(await step(history, 'redo')).toBeUndefined()
  const first = { id: 'a' }
  const second = { id: 'b' }
  const third = { id: 'c' }
  history.record(first)
  history.record(second)
  expect(await step(history, 'undo')).toBe(second)
  expect(await step(history, 'undo')).toBe(first)
  expect(await step(history, 'undo')).toBeUndefined()
  expect(await step(history, 'redo')).toBe(first)
  history.record(third)
  expect(await step(history, 'redo')).toBeUndefined()
  expect(await step(history, 'undo')).toBe(third)
  expect(await step(history, 'undo')).toBe(first)
  expect(await step(history, 'redo')).toBe(first)
  expect(await step(history, 'redo')).toBe(third)
  expect(await step(history, 'redo')).toBeUndefined()
})

it('retains exactly the last 100 entries', async () => {
  const history = createHistory<number>()
  for (let i = 0; i < 120; i++) history.record(i)
  for (let i = 119; i >= 20; i--) expect(await step(history, 'undo')).toBe(i)
  expect(await step(history, 'undo')).toBeUndefined()
  for (let i = 20; i < 120; i++) expect(await step(history, 'redo')).toBe(i)
  expect(await step(history, 'redo')).toBeUndefined()
})

function answer() {
  let resolve!: (done: boolean) => void
  let reject!: (error: Error) => void
  const promise = new Promise<boolean>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

it('keeps a refused step next and an edit made meanwhile after it', async () => {
  const history = createHistory<string>()
  history.record('a')
  history.record('b')
  const undo = answer()
  const undoing = history.replay('undo', () => undo.promise)
  history.record('c')
  let ran = false
  await history.replay('undo', () => (ran = true))
  expect(ran).toBe(false)
  undo.resolve(false)
  await undoing
  expect(await step(history, 'undo')).toBe('c')
  expect(await step(history, 'undo')).toBe('b')

  const redo = answer()
  const redoing = history.replay('redo', () => redo.promise)
  history.record('d')
  redo.reject(Error('offline'))
  await expect(redoing).rejects.toThrow('offline')
  expect(await step(history, 'undo')).toBe('d')
  expect(await step(history, 'undo')).toBe('a')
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
