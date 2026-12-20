import { createRowLookup } from '../../packages/grid/src/row-lookup'
import { describe, expect, it, vi } from 'vitest'
import {
  checkboxInterval,
  clearSelection,
  headerState,
  isSelected,
  selectAll,
  selectedCount,
  setRow,
  setRows,
} from '../../packages/grid/src/row-selection'

function noScan(): never {
  throw new Error('Unexpected row scan')
}

describe('row selection', () => {
  it('keeps explicit ids when every current row is selected', () => {
    const empty = clearSelection()
    const one = setRow(empty, 'a', true, 2)
    const both = setRows(one, ['a', 'b', 'b'], true, 2)
    expect(headerState(empty, 2, noScan)).toBe(false)
    expect(headerState(one, 2, noScan)).toBe('mixed')
    expect(isSelected(one, 'b')).toBe(false)
    expect(both).toEqual({ mode: 'some', ids: new Set(['a', 'b']) })
    expect(isSelected(both, 'c')).toBe(false)
    expect(selectedCount(both, 3)).toBe(2)
    expect(setRow(both, 'b', false, 2)).toEqual(one)
    expect(setRows(both, ['b', 'a'], false, 2)).toEqual(empty)
  })

  it('requires every item to be loaded and selected, even with hidden ids', () => {
    const some = setRows(clearSelection(), ['hidden', 'a', 'b'], true, 3)
    expect(headerState(some, 2, () => ['a'])).toBe('mixed')
    expect(headerState(some, 2, () => ['a', 'c'])).toBe('mixed')
    expect(headerState(some, 2, () => ['a', 'b'])).toBe(true)
    expect(selectedCount(some, 2)).toBe(3)
    expect(headerState(clearSelection(), 0, noScan)).toBe(false)
  })

  it('selects the result without scanning and preserves unrelated exceptions', () => {
    const all = selectAll()
    expect(headerState(all, 100_000, noScan)).toBe(true)
    expect(selectedCount(all, 100_000)).toBe(100_000)
    const one = setRow(all, 'a', false, 4)
    const three = setRows(one, ['b', 'c', 'c'], false, 4)
    expect(three).toEqual({ mode: 'all', except: new Set(['a', 'b', 'c']) })
    expect(isSelected(three, 'd')).toBe(true)
    expect(isSelected(three, 'b')).toBe(false)
    expect(selectedCount(three, 4)).toBe(1)
    expect(headerState(three, 4, noScan)).toBe('mixed')
    expect(setRows(three, ['c', 'b'], true, 4)).toEqual(one)
    expect(setRow(one, 'a', true, 4)).toEqual(all)
    expect(setRow(three, 'd', false, 4)).toEqual(clearSelection())
    expect(setRows(one, ['b', 'c', 'd'], false, 4)).toEqual(clearSelection())
  })
})

it('resolves clicks by index and identity, skipping groups in either direction', () => {
  const anchor = { index: 2, id: 'last' }
  const target = { index: 0, id: 'first' }
  const rows = [
    { kind: 'item', id: 'first' },
    { kind: 'group', id: 'g' },
    { kind: 'item', id: 'last' },
  ] as const
  const get = (index: number) => rows.at(index)
  expect(checkboxInterval(get, anchor, target)).toEqual({
    start: 0,
    end: 3,
    ids: ['first', 'last'],
  })
  expect(checkboxInterval(get, target, anchor)).toEqual(
    checkboxInterval(get, anchor, target),
  )
  expect(checkboxInterval(get, undefined, target)).toBeUndefined()
  expect(
    checkboxInterval(get, { index: 1, id: 'last' }, target),
  ).toBeUndefined()
  expect(
    checkboxInterval((i) => (i === 1 ? undefined : get(i)), anchor, target),
  ).toEqual({ start: 0, end: 3, ids: undefined })
})

function delayedIds() {
  let resolve!: (ids: readonly string[]) => void
  let reject!: (reason: Error) => void
  const promise = new Promise<readonly string[]>((done, fail) => {
    resolve = done
    reject = fail
  })
  return { promise, resolve, reject }
}

it('requests all ids once for a gap and applies them together', async () => {
  const lookup = createRowLookup()
  const apply = vi.fn()
  const pending = delayedIds()
  const request = vi.fn(() => pending.promise)
  lookup.load(request, 4, 7, 'c', apply)
  expect(request).toHaveBeenCalledExactlyOnceWith(
    4,
    7,
    expect.objectContaining({ aborted: false }),
  )
  expect(apply).not.toHaveBeenCalled()
  pending.resolve(['a', 'b', 'c'])
  await pending.promise
  expect(apply).toHaveBeenCalledExactlyOnceWith(['a', 'b', 'c'])
  expect(lookup.snapshot()).toBeUndefined()
})

it('delays the spinner, ignores late ids and leaves a rejected interval alone', async () => {
  vi.useFakeTimers()
  try {
    const lookup = createRowLookup()
    const apply = vi.fn()
    const pending = delayedIds()
    const request = vi.fn(() => pending.promise)
    lookup.load(request, 3, 9, 'a', apply)
    expect(request).toHaveBeenCalledExactlyOnceWith(
      3,
      9,
      expect.objectContaining({ aborted: false }),
    )
    vi.advanceTimersByTime(299)
    expect(lookup.snapshot()).toBeUndefined()
    vi.advanceTimersByTime(1)
    expect(lookup.snapshot()).toBe('a')
    lookup.cancel()
    expect(request).toHaveBeenCalledWith(
      3,
      9,
      expect.objectContaining({ aborted: true }),
    )
    expect(lookup.snapshot()).toBeUndefined()
    const second = delayedIds()
    lookup.load(() => second.promise, 7, 12, 'b', apply)
    vi.advanceTimersByTime(300)
    pending.resolve(['stale'])
    await pending.promise
    expect(lookup.snapshot()).toBe('b')
    second.reject(Error('unavailable'))
    await expect(second.promise).rejects.toThrow('unavailable')
    expect(lookup.snapshot()).toBeUndefined()
    expect(apply).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})
