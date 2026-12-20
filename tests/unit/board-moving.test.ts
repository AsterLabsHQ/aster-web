import { expect, it, vi } from 'vitest'
import {
  dragValid,
  dropAt,
  moveCards,
  projectBoard,
  stepMove,
  projectMoves,
  waitingMove,
  sameOrder,
} from '../../packages/board/src/moving'
import type { BoardProps, BoardMove } from '../../packages/board/src/types'

const slots = [
  { index: 0, start: 0, end: 80 },
  { index: 1, start: 88, end: 208 },
  { index: 2, start: 216, end: 246 },
  { index: 3, start: 254, end: 314 },
]
const read = (i: number) => 'abcd'.at(i)
const signal = {
  aborted: false,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
}

it('uses actual midpoints, and skips moving cards on both sides of the line', () => {
  const at = (y: number, ids = '') => dropAt(slots, y, 4, read, new Set(ids))
  expect(at(39)).toEqual({ line: 0, place: { kind: 'start' } })
  expect(at(147)).toEqual({
    line: 84,
    place: { kind: 'between', after: 'a', before: 'b' },
  })
  expect(at(148)).toEqual({
    line: 212,
    place: { kind: 'between', after: 'b', before: 'c' },
  })
  expect(at(155, 'bc')).toEqual({
    line: 212,
    place: { kind: 'between', after: 'a', before: 'd' },
  })
  expect(at(270, 'd')).toEqual({ line: 250, place: { kind: 'end' } })
  expect(at(320)).toEqual({ line: 314, place: { kind: 'end' } })
  expect(dropAt([], 0, 0, read, new Set())).toEqual({
    line: 0,
    place: { kind: 'start' },
  })
})

it('uses only known anchors and re-evaluates the gap when data arrives', () => {
  const at = (cards: string) =>
    dropAt(slots, 150, 4, (i) => cards.at(i), new Set())
  expect(at('a')).toBeUndefined()
  expect(at('ab')).toEqual({
    line: 212,
    place: { kind: 'between', after: 'b' },
  })
  expect(at('axbc')).toEqual({
    line: 212,
    place: { kind: 'between', after: 'x', before: 'b' },
  })
  expect(
    dropAt(
      slots.filter((item) => item.index !== 1),
      150,
      4,
      read,
      new Set(),
    ),
  ).toBeUndefined()
})

function source(right = 'efg'): BoardProps {
  const data = new Map([
    ['left', 'abcd'],
    ['right', right],
  ])
  return {
    resultKey: 'result',
    label: 'Task board',
    columns: Array.from(data, ([id, text]) => ({
      id,
      title: id,
      count: text.length,
      collapsed: false,
      addable: false,
    })),
    getCard(column, index) {
      const id = data.get(column)?.at(index)
      if (id !== undefined)
        return { id, title: id, key: id, type: 'task', facts: [] }
    },
    locateCard(id) {
      for (const [columnId, rows] of data) {
        const index = rows.indexOf(id)
        if (index >= 0) return { columnId, index }
      }
    },
    cardIds: vi.fn((column: string, start: number, end: number) =>
      Promise.resolve(Array.from(data.get(column)?.slice(start, end) ?? '')),
    ),
    onRangeChange: vi.fn(),
    onOpen: vi.fn(),
    onColumnToggle: vi.fn(),
    selection: { mode: 'some', ids: new Set() },
    onSelectionChange: vi.fn(),
    labels: {
      loading: '',
      empty: '',
      unassigned: '',
      count: vi.fn(),
      overLimit: vi.fn(),
      add: vi.fn(),
      expand: vi.fn(),
      collapse: vi.fn(),
    },
    moving: {
      order: 'manual',
      targets: vi.fn(),
      onMove: vi.fn(),
      labels: {
        moveTo: '',
        up: '',
        down: '',
        sortedBy: '',
        pending: '',
        moved: vi.fn(),
      },
    },
  }
}

it('steps one place in manual order without wrapping or crossing columns', () => {
  const board = source()
  expect(stepMove(board, 'a', -1)).toBeUndefined()
  expect(stepMove(board, 'b', -1)).toEqual({
    cardIds: ['b'],
    toColumn: 'left',
    place: { kind: 'start' },
  })
  expect(stepMove(board, 'b', 1)).toEqual({
    cardIds: ['b'],
    toColumn: 'left',
    place: { kind: 'between', after: 'c', before: 'd' },
  })
  expect(stepMove(board, 'c', 1)?.place).toEqual({ kind: 'end' })
  expect(stepMove(board, 'd', 1)).toBeUndefined()
})

it('allows window eviction but cancels if a card becomes busy or its position contradicts its id', () => {
  const board = source()
  expect(
    dragValid({ ...board, pending: new Set(['e']) }, ['a', 'e'], board),
  ).toBe(false)
  expect(
    dragValid(
      { ...board, locateCard: () => undefined, getCard: () => undefined },
      ['a'],
      board,
    ),
  ).toBe(true)
  expect(
    dragValid(
      { ...board, locateCard: () => ({ columnId: 'right', index: 1 }) },
      ['a'],
      board,
    ),
  ).toBe(false)
})

it('never removes a replacement from the old slot after an external deletion', () => {
  const board = source()
  const replacement = {
    ...board,
    locateCard: () => undefined,
    getCard: () => board.getCard('left', 1),
  }
  expect(dragValid(replacement, ['a'], board)).toBe(false)
  expect(
    dragValid(
      { ...replacement, columns: [], getCard: () => undefined },
      ['a'],
      board,
    ),
  ).toBe(false)
  const view = projectBoard(
    replacement,
    { cardIds: ['a'], toColumn: 'right', place: { kind: 'start' } },
    moveCards(board, ['a']),
    board,
  )
  expect(view.getCard('left', 0)?.id).toBe('b')
  expect(view.columns.map((c) => c.count)).toEqual([4, 3])
})

it('maps windows and ids around a sparse selection, including a move within the destination', async () => {
  const board = source()
  const move: BoardMove = {
    cardIds: ['b', 'd', 'f'],
    toColumn: 'right',
    place: { kind: 'between', after: 'e', before: 'g' },
  }
  const view = projectBoard(board, move, moveCards(board, move.cardIds))
  expect(view.columns.map((column) => column.count)).toEqual([2, 5])
  for (const [column, order] of [
    ['left', 'ac'],
    ['right', 'ebdfg'],
  ] as const) {
    for (const [index, id] of Array.from(order).entries()) {
      expect(view.locateCard(id)).toEqual({ columnId: column, index })
      expect(view.getCard(column, index)?.id).toBe(id)
    }
    for (let start = 0; start < order.length; start++) {
      for (let end = start + 1; end <= order.length; end++) {
        expect(await view.cardIds(column, start, end, signal)).toEqual(
          Array.from(order.slice(start, end)),
        )
      }
    }
  }
  view.onRangeChange('left', 0, 2)
  view.onRangeChange('right', 1, 4)
  view.onRangeChange('right', 3, 5)
  expect(vi.mocked(board.onRangeChange).mock.calls).toEqual([
    ['left', 0, 3],
    ['right', 0, 0],
    ['right', 2, 3],
  ])
})

it('retains a pending card after its source window closes', () => {
  const board = source()
  const evicted = {
    ...board,
    locateCard: () => undefined,
    getCard: () => undefined,
  }
  for (const kind of ['start', 'end', 'sorted'] as const) {
    const view = projectBoard(
      evicted,
      { cardIds: ['a'], toColumn: 'right', place: { kind } },
      moveCards(board, ['a']),
      board,
    )
    const index = kind === 'end' ? 3 : 0
    expect(view.locateCard('a')).toEqual({ columnId: 'right', index })
    expect(view.getCard('right', index)?.id).toBe('a')
    expect(view.columns.map((c) => c.count)).toEqual([3, 4])
  }
})

function gap(id: string, after = 'e', before = 'f'): BoardMove {
  return {
    cardIds: [id],
    toColumn: 'right',
    place: { kind: 'between', after, before },
  }
}
function order(board: BoardProps) {
  return board.columns.map((c) =>
    Array.from({ length: c.count }, (_, i) => board.getCard(c.id, i)?.id).join(
      '',
    ),
  )
}
it('projects two submissions into one gap and reports the underlying server window', async () => {
  const board = source()
  const first = waitingMove(board, gap('a'))
  const second = waitingMove(projectMoves(board, [first]), gap('b'))
  const view = projectMoves(board, [first, second])
  expect(order(view)).toEqual(['cd', 'eabfg'])
  expect(view.sourceRange?.('right', 1, 4)).toEqual({ first: 1, last: 2 })
  expect(await view.cardIds('right', 0, 5, signal)).toEqual(Array.from('eabfg'))
  expect(stepMove(view, 'a', 1)).toBeUndefined()
  expect(stepMove(view, 'b', 1)).toBeUndefined()
  expect(stepMove(view, 'c', 1)?.place).toEqual({ kind: 'end' })
})
it('anchors the second move to the first, then keeps it when the first is refused', () => {
  const board = source()
  const first = waitingMove(board, gap('a'))
  const second = waitingMove(projectMoves(board, [first]), gap('b', 'e', 'a'))
  expect(order(projectMoves(board, [first, second]))).toEqual(['cd', 'ebafg'])
  expect(order(projectMoves(board, [second]))).toEqual(['acd', 'ebfg'])
})
it('rebases both moves on new data and retains the remaining move after acceptance', () => {
  const board = source()
  const first = waitingMove(board, gap('a'))
  const second = waitingMove(projectMoves(board, [first]), gap('b', 'a', 'f'))
  const fresh = source('xefg')
  expect(order(projectMoves(fresh, [first, second]))).toEqual(['cd', 'xeabfg'])
  expect(order(projectMoves(projectMoves(fresh, [first]), [second]))).toEqual([
    'cd',
    'xeabfg',
  ])
})
it('skips only provably unchanged orders', () => {
  const board = source()
  const same = (ids: string, place: BoardMove['place']) =>
    sameOrder(board, { cardIds: Array.from(ids), toColumn: 'left', place })
  expect(same('b', { kind: 'between', after: 'a', before: 'c' })).toBe(true)
  expect(same('bc', { kind: 'between', after: 'a', before: 'd' })).toBe(true)
  expect(same('cb', { kind: 'between', after: 'a', before: 'd' })).toBe(false)
  expect(same('ab', { kind: 'start' })).toBe(true)
  expect(same('cd', { kind: 'end' })).toBe(true)
  expect(same('ac', { kind: 'start' })).toBe(false)
  expect(same('ac', { kind: 'sorted' })).toBe(true)
  expect(same('ae', { kind: 'sorted' })).toBe(false)
  expect(
    sameOrder(
      { ...board, getCard: () => undefined },
      { cardIds: ['a'], toColumn: 'left', place: { kind: 'start' } },
    ),
  ).toBe(false)
})

it('keeps server coordinates when eviction precedes refusal', async () => {
  const board = source()
  const first = waitingMove(board, gap('a'))
  const second = waitingMove(projectMoves(board, [first]), gap('b', 'e', 'a'))
  const evicted = {
    ...board,
    getCard: () => undefined,
    locateCard: () => undefined,
  }
  const view = projectMoves(evicted, [second])
  expect(await view.cardIds('left', 0, 3, signal)).toEqual(Array.from('acd'))
  expect(await view.cardIds('right', 0, 4, signal)).toEqual(Array.from('ebfg'))
})
it('retains the gap when both neighbors leave in a refused batch', () => {
  const board = source()
  const first = waitingMove(board, { ...gap('a'), cardIds: ['a', 'b'] })
  const second = waitingMove(projectMoves(board, [first]), gap('c', 'a', 'b'))
  expect(order(projectMoves(board, [first, second]))).toEqual(['d', 'eacbfg'])
  expect(order(projectMoves(board, [second]))).toEqual(['abd', 'ecfg'])
})
