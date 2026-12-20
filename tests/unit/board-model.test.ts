import { describe, expect, it, vi } from 'vitest'
import {
  activeAt,
  reconcileActive,
  cardInterval,
} from '../../packages/board/src/model'
import type {
  BoardColumn,
  BoardCard,
  BoardList,
} from '../../packages/board/src/types'

const inbox: BoardColumn = {
  id: 'inbox',
  title: 'Inbox',
  count: 4000,
  collapsed: false,
  addable: true,
}
const done = { ...inbox, id: 'done', title: 'Done', count: 4 }
function getCard({ columnId: column }: BoardList, index: number): BoardCard {
  const id = column + String(index)
  return { id, key: id, title: id, type: 'task', facts: [] }
}
const initial = activeAt(inbox, 2, getCard)

describe('board selection', () => {
  const target = activeAt(inbox, 5, getCard)

  it('extends in either direction without reading cards outside the interval', () => {
    for (const [start, end] of [
      [initial, target],
      [target, initial],
    ] as const) {
      const read = vi.fn(getCard)
      expect(cardInterval(start, end, read)).toEqual({
        start: 2,
        end: 6,
        ids: ['inbox2', 'inbox3', 'inbox4', 'inbox5'],
      })
      expect(read.mock.calls).toEqual([
        [{ columnId: 'inbox' }, 2],
        [{ columnId: 'inbox' }, 3],
        [{ columnId: 'inbox' }, 4],
        [{ columnId: 'inbox' }, 5],
      ])
    }
  })

  it('starts at the target when there is no anchor in its column', () => {
    for (const anchor of [undefined, activeAt(done, 0, getCard)]) {
      expect(cardInterval(anchor, target, getCard)).toEqual({
        start: 5,
        end: 6,
        ids: ['inbox5'],
      })
    }
  })

  it('requests the entire interval when a card is missing', () => {
    const read = vi.fn((column: BoardList, index: number) =>
      index === 3 ? undefined : getCard(column, index),
    )
    expect(cardInterval(target, initial, read)).toEqual({
      start: 2,
      end: 6,
      ids: undefined,
    })
    expect(read.mock.calls).toEqual([
      [{ columnId: 'inbox' }, 2],
      [{ columnId: 'inbox' }, 3],
    ])
  })
})

describe('active card', () => {
  it('starts at the first column and never reads an absent card', () => {
    const read = vi.fn(getCard)
    const empty = { ...inbox, count: 0 }
    const header = reconcileActive(
      undefined,
      [empty, done],
      read,
      () => undefined,
    )
    expect(header).toEqual({ columnId: 'inbox', index: -1, id: undefined })
    expect(reconcileActive(header, [], read, () => undefined)).toBeUndefined()
    expect(read).not.toHaveBeenCalled()
    expect(reconcileActive(header, [inbox], read, () => undefined)).toEqual(
      activeAt(inbox, 0, getCard),
    )
  })

  it('keeps the position when the id is unknown and takes the id when it arrives', () => {
    const unknown = vi.fn(() => undefined)
    const waiting = reconcileActive(initial, [inbox], () => undefined, unknown)
    expect(waiting).toEqual({ ...initial, id: undefined })
    const next = (column: BoardList, index: number) =>
      getCard(column, index + 1)
    expect(reconcileActive(waiting, [inbox], next, unknown)).toEqual({
      ...initial,
      id: 'inbox3',
    })
    expect(unknown.mock.calls).toEqual([['inbox2']])
  })

  it('tracks an identity across reordering and a change of column without scanning', () => {
    const read = vi.fn(getCard)
    for (const columnId of ['inbox', 'done']) {
      const position = { columnId, index: 1 }
      expect(
        reconcileActive(initial, [inbox, done], read, () => position),
      ).toEqual({
        ...position,
        id: initial.id,
      })
    }
    expect(read).not.toHaveBeenCalled()
  })

  it('restores the same card after its column reopens', () => {
    const locate = () => ({ columnId: 'inbox', index: 2 })
    const strip = reconcileActive(
      initial,
      [{ ...inbox, collapsed: true }],
      getCard,
      locate,
    )
    expect(strip).toEqual({ ...initial, index: -1 })
    expect(reconcileActive(strip, [inbox], getCard, locate)).toEqual(initial)
  })

  it('takes the replacement, or the new last card when the old position is gone', () => {
    const columns = [inbox, { ...done, collapsed: true }]
    const next = (column: BoardList, index: number) =>
      getCard(column, index + 1)
    expect(
      reconcileActive(initial, columns, next, () => ({
        columnId: 'done',
        index: 1,
      })),
    ).toEqual({ ...initial, id: 'inbox3' })
    expect(
      reconcileActive(
        initial,
        [{ ...inbox, count: 2 }],
        getCard,
        () => undefined,
      ),
    ).toEqual(activeAt(inbox, 1, getCard))
    expect(reconcileActive(initial, [done], getCard, () => undefined)).toEqual(
      activeAt(done, 0, getCard),
    )
  })
})
