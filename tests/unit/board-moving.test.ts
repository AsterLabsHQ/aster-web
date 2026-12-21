import { expect, it, vi } from 'vitest'
import { laneReports } from '../../packages/board/src/lanes'
import {
  commonOrigin,
  targetReason,
  dragValid,
  dropAt,
  moveCards,
  projectBoard,
  stepMove,
  projectMoves,
  waitingMove,
  sameOrder,
} from '../../packages/board/src/moving'
import type {
  BoardProps,
  BoardMove,
  BoardList,
} from '../../packages/board/src/types'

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
    getCard({ columnId: column }, index) {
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
    cardIds: vi.fn(
      ({ columnId: column }: BoardList, start: number, end: number) =>
        Promise.resolve(Array.from(data.get(column)?.slice(start, end) ?? '')),
    ),
    onRangeChange: vi.fn(),
    onOpen: vi.fn(),
    onColumnToggle: vi.fn(),
    selection: { mode: 'some', ids: new Set() },
    onSelectionChange: vi.fn(),
    labels: {
      showMore: () => '',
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

const items = [{ index: 0, start: 0, end: 1, size: 1, key: 0, lane: 0 }]
const windowView = {
  items,
  count: 1,
  range: { startIndex: 0, endIndex: 0 },
}
function laneLayout() {
  const data = source('efghijklmnopqrs')
  const lanes = [
    {
      id: 'top',
      title: 'Top',
      collapsed: false,
      addable: false,
      count: 19,
      counts: new Map(data.columns.map((column) => [column.id, column.count])),
    },
  ]
  const sourceReport = vi.fn<BoardProps['onRangeChange']>()
  const board = {
    ...data,
    lanes,
    onLaneToggle: vi.fn(),
    locateCard(id: string) {
      const at = data.locateCard(id)
      if (at) return { ...at, laneId: 'top' }
    },
  }
  const columns = [
    ...items,
    { index: 1, start: 1, end: 2, size: 1, key: 1, lane: 0 },
  ]
  return {
    board,
    items: columns,
    lanes,
    sourceReport,
    limits: new Map<string, number>(),
  }
}

it('requests the two cards past the last shown card for a manual step', () => {
  const layout = laneLayout()
  laneReports()(layout, windowView)
  expect(layout.sourceReport.mock.calls).toEqual([
    [topLeft, 0, 4],
    [topRight, 0, 12],
  ])
  const end = layout.sourceReport.mock.calls[1]?.[2] ?? 0
  const board = {
    ...layout.board,
    getCard: (list: BoardList, i: number) =>
      i < end ? layout.board.getCard(list, i) : undefined,
  }
  expect(stepMove(board, 'n', 1)?.place).toEqual({
    kind: 'between',
    after: 'o',
    before: 'p',
  })
})

it('disables a step until both sides of its gap are known', () => {
  const board = source()
  for (const missing of [2, 3]) {
    const sparse = {
      ...board,
      getCard: (list: BoardList, i: number) =>
        i === missing ? undefined : board.getCard(list, i),
    }
    expect(stepMove(sparse, 'b', 1)).toBeUndefined()
  }
})

it('closes each outstanding range once when the final lane leaves', () => {
  const report = laneReports()
  const layout = laneLayout()
  report(layout, windowView)
  layout.sourceReport.mockClear()
  const empty = { ...layout, lanes: [] }
  report(empty, windowView)
  report(empty, { items: [], count: 0, range: null })
  expect(layout.sourceReport.mock.calls).toEqual([
    [topLeft, 0, 0],
    [topRight, 0, 0],
  ])
})

it('steps one place in manual order without wrapping or crossing columns', () => {
  const board = source()
  expect(stepMove(board, 'a', -1)).toBeUndefined()
  expect(stepMove(board, 'b', -1)).toEqual({
    cardIds: ['b'],
    to: { columnId: 'left' },
    place: { kind: 'start' },
  })
  expect(stepMove(board, 'b', 1)).toEqual({
    cardIds: ['b'],
    to: { columnId: 'left' },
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
    getCard: () => board.getCard({ columnId: 'left' }, 1),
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
    { cardIds: ['a'], to: { columnId: 'right' }, place: { kind: 'start' } },
    moveCards(board, ['a']),
    board,
  )
  expect(view.getCard({ columnId: 'left' }, 0)?.id).toBe('b')
  expect(view.columns.map((c) => c.count)).toEqual([4, 3])
})

it('maps windows and ids around a sparse selection, including a move within the destination', async () => {
  const board = source()
  const move: BoardMove = {
    cardIds: ['b', 'd', 'f'],
    to: { columnId: 'right' },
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
      expect(view.getCard({ columnId: column }, index)?.id).toBe(id)
    }
    for (let start = 0; start < order.length; start++) {
      for (let end = start + 1; end <= order.length; end++) {
        expect(
          await view.cardIds({ columnId: column }, start, end, signal),
        ).toEqual(Array.from(order.slice(start, end)))
      }
    }
  }
  view.onRangeChange({ columnId: 'left' }, 0, 2)
  view.onRangeChange({ columnId: 'right' }, 1, 4)
  view.onRangeChange({ columnId: 'right' }, 3, 5)
  expect(vi.mocked(board.onRangeChange).mock.calls).toEqual([
    [{ columnId: 'left' }, 0, 3],
    [{ columnId: 'right' }, 0, 0],
    [{ columnId: 'right' }, 2, 3],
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
      { cardIds: ['a'], to: { columnId: 'right' }, place: { kind } },
      moveCards(board, ['a']),
      board,
    )
    const index = kind === 'end' ? 3 : 0
    expect(view.locateCard('a')).toEqual({ columnId: 'right', index })
    expect(view.getCard({ columnId: 'right' }, index)?.id).toBe('a')
    expect(view.columns.map((c) => c.count)).toEqual([3, 4])
  }
})

function gap(id: string, after = 'e', before = 'f'): BoardMove {
  return {
    cardIds: [id],
    to: { columnId: 'right' },
    place: { kind: 'between', after, before },
  }
}
function order(board: BoardProps) {
  return board.columns.map((c) =>
    Array.from(
      { length: c.count },
      (_, i) => board.getCard({ columnId: c.id }, i)?.id,
    ).join(''),
  )
}
it('projects two submissions into one gap and reports the underlying server window', async () => {
  const board = source()
  const first = waitingMove(board, gap('a'))
  const second = waitingMove(projectMoves(board, [first]), gap('b'))
  const view = projectMoves(board, [first, second])
  expect(order(view)).toEqual(['cd', 'eabfg'])
  expect(view.sourceRange?.({ columnId: 'right' }, 1, 4)).toEqual({
    first: 1,
    last: 2,
  })
  expect(await view.cardIds({ columnId: 'right' }, 0, 5, signal)).toEqual(
    Array.from('eabfg'),
  )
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
    sameOrder(board, {
      cardIds: Array.from(ids),
      to: { columnId: 'left' },
      place,
    })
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
      { cardIds: ['a'], to: { columnId: 'left' }, place: { kind: 'start' } },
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
  expect(await view.cardIds({ columnId: 'left' }, 0, 3, signal)).toEqual(
    Array.from('acd'),
  )
  expect(await view.cardIds({ columnId: 'right' }, 0, 4, signal)).toEqual(
    Array.from('ebfg'),
  )
})
it.each(['after', 'before'] as const)(
  'retains the gap when its only neighbor (%s) is refused',
  (side) => {
    const board = source('efghijklmnop')
    const first = waitingMove(board, gap('a', 'm', 'n'))
    const second = waitingMove(projectMoves(board, [first]), {
      cardIds: ['b'],
      to: { columnId: 'right' },
      place: { kind: 'between', [side]: 'a' },
    })
    expect(order(projectMoves(board, [second]))).toEqual([
      'acd',
      'efghijklmbnop',
    ])
  },
)
it('retains the gap when both neighbors leave in a refused batch', () => {
  const board = source()
  const first = waitingMove(board, { ...gap('a'), cardIds: ['a', 'b'] })
  const second = waitingMove(projectMoves(board, [first]), gap('c', 'a', 'b'))
  expect(order(projectMoves(board, [first, second]))).toEqual(['d', 'eacbfg'])
  expect(order(projectMoves(board, [second]))).toEqual(['abd', 'ecfg'])
})

const topLeft = { columnId: 'left', laneId: 'top' }
const topRight = { columnId: 'right', laneId: 'top' }
const bottomLeft = { columnId: 'left', laneId: 'bottom' }
const bottomRight = { columnId: 'right', laneId: 'bottom' }

function swimlanes(): BoardProps {
  const board = source()
  const rows = [
    { list: topLeft, ids: 'ab' },
    { list: topRight, ids: 'ef' },
    { list: bottomLeft, ids: 'cd' },
    { list: bottomRight, ids: 'g' },
  ]
  function cell(list: BoardList) {
    return rows.find(
      (row) =>
        row.list.columnId === list.columnId && row.list.laneId === list.laneId,
    )?.ids
  }
  return {
    ...board,
    lanes: ['top', 'bottom'].map((id) => ({
      id,
      title: id,
      collapsed: false,
      addable: false,
      count: id === 'top' ? 4 : 3,
      counts: new Map([
        ['left', 2],
        ['right', id === 'top' ? 2 : 1],
      ]),
    })),
    onLaneToggle: vi.fn(),
    locateCard(id) {
      for (const { list, ids } of rows) {
        const index = ids.indexOf(id)
        if (index >= 0) return { ...list, index }
      }
    },
    getCard(list, index) {
      const id = cell(list)?.at(index)
      if (id !== undefined)
        return { id, key: id, title: id, type: 'task', facts: [] }
    },
    cardIds: (list, start, end) =>
      Promise.resolve(Array.from(cell(list)?.slice(start, end) ?? '')),
  }
}

it('checks only changed fields, with column refusals first', () => {
  const { locateCard } = swimlanes()
  const targets = {
    columns: new Map([['left', { reason: 'column' }]]),
    lanes: new Map([['bottom', { reason: 'lane' }]]),
  }
  expect(commonOrigin(['a', 'c'], locateCard)).toEqual({ columnId: 'left' })
  expect(commonOrigin(['g', 'c'], locateCard)).toEqual({ laneId: 'bottom' })
  expect(commonOrigin(['g', 'a'], locateCard)).toEqual({})
  const reason = (ids: string) =>
    targetReason(targets, bottomLeft, commonOrigin(Array.from(ids), locateCard))
  expect(reason('e')).toBe('column')
  expect(reason('g')).toBe('column')
  expect(reason('a')).toBe('lane')
  expect(reason('cd')).toBeUndefined()
  expect(reason('ac')).toBe('lane')
  expect(reason('gc')).toBe('column')
  expect(targetReason(undefined, bottomLeft, {})).toBeUndefined()
})

it('drops below Show more after the last stationary shown card', () => {
  const loaded = vi.fn((i: number) => 'abcde'.at(i))
  expect(dropAt(slots, 420, 400, loaded, new Set(), 4)).toEqual({
    line: 314,
    place: { kind: 'between', after: 'd' },
  })
  expect(dropAt(slots, 420, 400, loaded, new Set(['d']), 4)).toEqual({
    line: 314,
    place: { kind: 'between', after: 'c' },
  })
  expect(loaded.mock.calls).toEqual([[3], [3], [2]])
  expect(dropAt(slots, 420, 400, () => undefined, new Set(), 4)).toBeUndefined()
})

it('keeps manual steps and unchanged-order checks inside one cell', () => {
  const board = swimlanes()
  expect(stepMove(board, 'c', 1)).toEqual({
    cardIds: ['c'],
    to: bottomLeft,
    place: { kind: 'end' },
  })
  expect(stepMove(board, 'd', 1)).toBeUndefined()
  for (const kind of ['sorted', 'end'] as const) {
    expect(
      sameOrder(board, { cardIds: ['b'], to: topLeft, place: { kind } }),
    ).toBe(true)
    expect(
      sameOrder(board, { cardIds: ['b'], to: bottomLeft, place: { kind } }),
    ).toBe(false)
  }
})

it('projects a batch across both fields, mapping ranges and counts by cell', async () => {
  const board = swimlanes()
  const move: BoardMove = {
    cardIds: ['a', 'c', 'e'],
    to: bottomRight,
    place: { kind: 'start' },
  }
  const view = projectMoves(board, [waitingMove(board, move)])
  expect(view.columns.map((c) => c.count)).toEqual([2, 5])
  expect(
    view.lanes?.map((l) => [
      l.count,
      l.counts.get('left'),
      l.counts.get('right'),
    ]),
  ).toEqual([
    [2, 1, 1],
    [5, 1, 4],
  ])
  expect(await view.cardIds(bottomRight, 0, 4, signal)).toEqual([
    'a',
    'c',
    'e',
    'g',
  ])
  expect(view.locateCard('c')).toEqual({ ...bottomRight, index: 1 })
  expect(view.sourcePosition?.({ ...bottomRight, index: 1 })).toEqual({
    ...bottomLeft,
    index: 0,
  })
  expect(view.getCard(bottomLeft, 0)?.id).toBe('d')
  expect(view.getCard(topLeft, 0)?.id).toBe('b')
  view.onRangeChange(topLeft, 0, 1)
  view.onRangeChange(bottomRight, 0, 4)
  expect(vi.mocked(board.onRangeChange).mock.calls).toEqual([
    [topLeft, 1, 2],
    [bottomRight, 0, 1],
  ])
})

it('projects a column-only move in selection order within each lane', async () => {
  const board = swimlanes()
  for (const kind of ['start', 'sorted'] as const) {
    const move = {
      cardIds: ['d', 'b', 'g', 'a'],
      to: { columnId: 'right' },
      place: { kind },
    }
    const view = projectMoves(board, [waitingMove(board, move)])
    expect(view.columns.map((c) => c.count)).toEqual([1, 6])
    expect(
      view.lanes?.map((l) => [
        l.count,
        l.counts.get('left'),
        l.counts.get('right'),
      ]),
    ).toEqual([
      [4, 0, 4],
      [3, 1, 2],
    ])
    for (const [list, ids] of [
      [topRight, 'baef'],
      [bottomRight, 'dg'],
      [bottomLeft, 'c'],
    ] as const) {
      for (const [index, id] of Array.from(ids).entries()) {
        expect(view.locateCard(id)).toEqual({ ...list, index })
        expect(view.getCard(list, index)?.id).toBe(id)
        expect(view.sourcePosition?.({ ...list, index })).toEqual(
          board.locateCard(id),
        )
      }
      expect(await view.cardIds(list, 0, ids.length, signal)).toEqual(
        Array.from(ids),
      )
    }
    expect(view.sourceRange?.(topRight, 0, 4)).toEqual({ first: 0, last: 2 })
    expect(view.sourceRange?.(bottomRight, 0, 2)).toEqual({ first: 0, last: 0 })
  }
})

it('retains both lanes through eviction and removes the whole request on refusal', async () => {
  const board = swimlanes()
  const evicted = {
    ...board,
    locateCard: () => undefined,
    getCard: () => undefined,
  }
  const first = waitingMove(
    evicted,
    {
      cardIds: ['a', 'c'],
      to: { columnId: 'right' },
      place: { kind: 'start' },
    },
    board,
  )
  const waiting = projectMoves(evicted, [first])
  expect(waiting.getCard(topRight, 0)?.id).toBe('a')
  expect(waiting.getCard(bottomRight, 0)?.id).toBe('c')
  expect(waiting.pending).toEqual(new Set(['a', 'c']))
  const second = waitingMove(projectMoves(board, [first]), {
    cardIds: ['b'],
    to: bottomRight,
    place: { kind: 'between', after: 'c', before: 'g' },
  })
  const both = projectMoves(evicted, [first, second])
  expect(await both.cardIds(bottomRight, 0, 3, signal)).toEqual(['c', 'b', 'g'])
  const later = projectMoves(evicted, [second])
  expect(later.pending).toEqual(new Set(['b']))
  expect(await later.cardIds(topRight, 0, 2, signal)).toEqual(['e', 'f'])
  expect(await later.cardIds(bottomRight, 0, 2, signal)).toEqual(['b', 'g'])
})

it('keeps a later move if its pending neighbor returns to another lane of the same column', async () => {
  const board = swimlanes()
  const first = waitingMove(board, {
    cardIds: ['a'],
    to: bottomLeft,
    place: { kind: 'start' },
  })
  const second = waitingMove(projectMoves(board, [first]), {
    cardIds: ['g'],
    to: bottomLeft,
    place: { kind: 'between', after: 'a', before: 'c' },
  })
  const both = projectMoves(board, [first, second])
  expect(await both.cardIds(bottomLeft, 0, 4, signal)).toEqual([
    'a',
    'g',
    'c',
    'd',
  ])
  const later = projectMoves(board, [second])
  expect(await later.cardIds(bottomLeft, 0, 3, signal)).toEqual(['g', 'c', 'd'])
  expect(later.pending).toEqual(new Set(['g']))
  expect(
    await projectMoves(board, [first]).cardIds(bottomLeft, 0, 3, signal),
  ).toEqual(['a', 'c', 'd'])
})
