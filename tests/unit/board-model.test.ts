import { describe, expect, it, vi } from 'vitest'
import {
  activeAt,
  reconcileActive,
  selectRange,
} from '../../packages/board/src/model'
import type { BoardColumn } from '../../packages/board/src/types'

const inbox: BoardColumn = {
  id: 'inbox',
  title: 'Inbox',
  count: 4000,
  collapsed: false,
  addable: true,
}
const done = { ...inbox, id: 'done', title: 'Done', count: 4 }
const getId = (column: string, index: number) => column + String(index)
const initial = activeAt(inbox, 2, getId)

describe('board selection', () => {
  const other = { mode: 'some', ids: new Set(['done0']) } as const
  const target = activeAt(inbox, 5, getId)

  it('extends in either direction without reading cards outside the interval', () => {
    for (const [start, end] of [
      [initial, target],
      [target, initial],
    ] as const) {
      const read = vi.fn(getId)
      expect(selectRange(other, start, end, read, 4004)).toEqual({
        mode: 'some',
        ids: new Set(['done0', 'inbox2', 'inbox3', 'inbox4', 'inbox5']),
      })
      expect(read.mock.calls).toEqual([
        ['inbox', 2],
        ['inbox', 3],
        ['inbox', 4],
        ['inbox', 5],
      ])
    }
    expect(other.ids).toEqual(new Set(['done0']))
  })

  it('starts at the target when there is no anchor in its column', () => {
    for (const anchor of [undefined, activeAt(done, 0, getId)]) {
      expect(selectRange(other, anchor, target, getId, 4004)).toEqual({
        mode: 'some',
        ids: new Set(['done0', 'inbox5']),
      })
    }
  })

  it('removes only exceptions in the selected interval', () => {
    const all = { mode: 'all', except: new Set(['inbox3', 'done3']) } as const
    expect(selectRange(all, initial, target, getId, 4004)).toEqual({
      mode: 'all',
      except: new Set(['done3']),
    })
  })
})

describe('active card', () => {
  it('starts at the first column and never reads an absent card', () => {
    const read = vi.fn(getId)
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
      activeAt(inbox, 0, getId),
    )
  })

  it('tracks an identity across reordering and a change of column without scanning', () => {
    const read = vi.fn(getId)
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
      getId,
      locate,
    )
    expect(strip).toEqual({ ...initial, index: -1 })
    expect(reconcileActive(strip, [inbox], getId, locate)).toEqual(initial)
  })

  it('takes the replacement, or the new last card when the old position is gone', () => {
    const columns = [inbox, { ...done, collapsed: true }]
    const next = (column: string, index: number) => getId(column, index + 1)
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
        getId,
        () => undefined,
      ),
    ).toEqual(activeAt(inbox, 1, getId))
    expect(reconcileActive(initial, [done], getId, () => undefined)).toEqual(
      activeAt(done, 0, getId),
    )
  })
})
