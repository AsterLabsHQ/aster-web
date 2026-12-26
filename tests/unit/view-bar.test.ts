import { expect, it } from 'vitest'
import { fitViews } from '../../packages/ui/src/view-bar-fit'

const views = [
  { id: '', name: 'All' },
  { id: 'a', name: 'Planned' },
  { id: 'b', name: 'Review' },
  { id: 'c', name: 'Blocked', stale: true },
  { id: 'd', name: 'Mine', personal: true },
]

function fit(value: string, room: number) {
  const widths = new Map<number | null, number>([
    [null, room],
    [-1, 20],
    [0, 30],
    [1, 42],
    [2, 31],
    [3, 27],
    [4, 18],
  ])
  const { visible, hidden } = fitViews(views, value, widths)
  return [visible.map((tab) => tab.id), hidden.map((tab) => tab.id)]
}

it('reserves the first and selected views while preserving both lists in order', () => {
  expect(fit('d', 109.75)).toEqual([
    ['', 'd'],
    ['a', 'b', 'c'],
  ])
  expect(fit('d', 110)).toEqual([
    ['', 'a', 'd'],
    ['b', 'c'],
  ])
  expect(fit('d', 141)).toEqual([['', 'a', 'b', 'd'], ['c']])
  expect(fit('b', 123)).toEqual([
    ['', 'a', 'b'],
    ['c', 'd'],
  ])
})

it('releases the overflow button for an exact fit and reserves All only once', () => {
  expect(fit('', 92)).toEqual([
    ['', 'a'],
    ['b', 'c', 'd'],
  ])
  expect(fit('b', 147.75)).toEqual([
    ['', 'a', 'b'],
    ['c', 'd'],
  ])
  expect(fit('b', 148)).toEqual([['', 'a', 'b', 'c', 'd'], []])
})
