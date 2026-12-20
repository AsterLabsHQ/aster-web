import { expect, it } from 'vitest'
import {
  navigation,
  laneHeader,
  moreButton,
} from '../../packages/board/src/navigation'
import { listKey } from '../../packages/board/src/lists'
import { cardInterval } from '../../packages/board/src/model'
import type { BoardList, BoardCard } from '../../packages/board/src/types'

function group(id: string, count: number) {
  return { id, title: id, collapsed: false, addable: true, count }
}
const a = { columnId: 'a', laneId: 'one' }
const b = { columnId: 'a', laneId: 'two' }
const c = { columnId: 'a', laneId: 'three' }
function getCard(list: BoardList, index: number): BoardCard {
  const id = listKey(list) + String(index)
  return { id, key: id, title: id, type: 'task', facts: [] }
}
const source = {
  columns: [group('a', 43), group('b', 1), group('c', 1), group('d', 0)],
  lanes: [
    {
      ...group('one', 42),
      counts: new Map([
        ['a', 41],
        ['c', 1],
      ]),
    },
    { ...group('two', 1), counts: new Map([['b', 1]]), collapsed: true },
    { ...group('three', 2), counts: new Map([['a', 2]]) },
  ],
  getCard,
  locateCard: () => undefined,
}
const { at, step, reconcile } = navigation(source, new Map())
it('follows a known position before its card arrives and keeps the lane limit until requested', () => {
  const position = { ...a, index: 24 }
  const board = {
    ...source,
    getCard: () => undefined,
    locateCard: (id: string) => (id === 'item' ? position : undefined),
  }
  const nav = navigation(board, new Map())
  expect(nav.opened('unknown')).toBeUndefined()
  expect(nav.opened(undefined)).toBeUndefined()
  const target = nav.opened('item')
  expect(target).toEqual({ ...position, id: 'item' })
  expect(nav.cell(a).size).toBe(10)
  const expanded = navigation(board, new Map([[listKey(a), 25]]))
  expect(expanded.reconcile(target)).toEqual(target)
})
it('targets a collapsed lane before a collapsed column without opening either', () => {
  const columns = source.columns.map((column) => ({
    ...column,
    collapsed: true,
  }))
  const nav = navigation(
    {
      ...source,
      columns,
      locateCard: (id) => ({ ...(id === 'lane' ? b : a), index: 0 }),
    },
    new Map(),
  )
  expect(nav.opened('lane')).toEqual(laneHeader(b))
  expect(nav.opened('strip')).toEqual({ columnId: 'a', index: -1, id: 'strip' })
  expect(nav.cell(a).size).toBe(0)
  expect(nav.cell(b).size).toBe(0)
})
it('crosses headers in the same column and skips empty lists', () => {
  expect(reconcile(undefined)).toEqual(at(a, 0))
  expect(step(at(a, 0), 'ArrowUp')).toEqual(laneHeader(a))
  expect(step(laneHeader(a), 'ArrowDown')).toEqual(at(a, 0))
  expect(step(at(a, 9), 'ArrowDown')).toEqual(moreButton(a))
  expect(step(moreButton(a), 'ArrowUp')).toEqual(at(a, 9))
  expect(step(moreButton(a), 'ArrowDown')).toEqual(laneHeader(b))
  expect(step(laneHeader(b), 'ArrowDown')).toEqual(laneHeader(c))
  expect(step(laneHeader(c), 'ArrowUp')).toEqual(laneHeader(b))
  expect(step(laneHeader(b), 'ArrowUp')).toEqual(at(a, 9))
  expect(step(laneHeader(c), 'ArrowDown')).toEqual(at(c, 0))
  expect(step(at(c, 1), 'ArrowDown')).toEqual(at(c, 1))
  const right = { ...a, columnId: 'c' }
  expect(step(at(a, 2), 'ArrowRight')).toEqual({ across: right })
  expect(step(at(right, 0), 'ArrowLeft')).toEqual({ across: a })
  expect(step(at(right, 0), 'ArrowRight')).toMatchObject({
    columnId: 'd',
    index: -1,
  })
})
it('only toggles a header in the requested direction', () => {
  for (const key of ['Enter', ' ', 'ArrowLeft'])
    expect(step(laneHeader(a), key)).toEqual({ toggle: 'one' })
  expect(step(laneHeader(a), 'ArrowRight')).toEqual(laneHeader(a))
  expect(step(laneHeader(b), 'ArrowRight')).toEqual({ toggle: 'two' })
  expect(step(laneHeader(b), 'ArrowLeft')).toEqual(laneHeader(b))
})
it('bounds selection, pages and endpoints by the shown cards', () => {
  expect(step(at(a, 0), 'End')).toEqual(at(a, 9))
  expect(step(at(a, 5), 'Home')).toEqual(at(a, 0))
  expect(step(at(a, 5), 'End', true)).toEqual(at(c, 1))
  expect(step(at(c, 1), 'Home', true)).toEqual(at(a, 0))
  expect(step(at(a, 9), 'ArrowDown', false, true)).toEqual(at(a, 9))
  expect(step(at(a, 0), 'ArrowUp', false, true)).toEqual(at(a, 0))
  expect(step(at(a, 0), 'PageDown')).toEqual({ page: 1 })
  expect(step(at(a, 9), 'PageUp')).toEqual({ page: -1 })
  expect(cardInterval(at(a, 9), at(c, 1), getCard)).toEqual({
    start: 1,
    end: 2,
    ids: [getCard(c, 1).id],
  })
  const expanded = navigation(source, new Map([[listKey(a), 30]]))
  expect(expanded.step(at(a, 9), 'ArrowDown')).toEqual(expanded.at(a, 10))
  expect(expanded.step(at(a, 0), 'End')).toEqual(expanded.at(a, 29))
})
