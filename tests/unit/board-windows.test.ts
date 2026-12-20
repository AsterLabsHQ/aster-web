import { expect, it, vi } from 'vitest'
import {
  cardRange,
  neighbor,
  rangeReporter,
} from '../../packages/board/src/windows'

it('finds the closest midpoint in a scrolled column of unequal heights', () => {
  const items = [
    { index: 4, start: 310, end: 410 },
    { index: 5, start: 410, end: 470 },
    { index: 6, start: 470, end: 620 },
  ]
  expect(neighbor(items, 400)).toBe(4)
  expect(neighbor(items, 405)).toBe(5)
  expect(neighbor(items, 620)).toBe(6)
})
it('clips four extra cards on both sides', () => {
  expect(cardRange({ startIndex: 2, endIndex: 5 }, 8)).toEqual({
    start: 0,
    end: 8,
  })
  expect(cardRange({ startIndex: 10, endIndex: 14 }, 30)).toEqual({
    start: 6,
    end: 19,
  })
})
it('reports changes independently and resets for another result', () => {
  const report = vi.fn()
  const send = rangeReporter()
  const range = { startIndex: 4, endIndex: 8 }
  send('a', range, 30, report)
  send('a', range, 30, report)
  send('b', range, 30, report)
  send('a', null, 30, report)
  send('a', null, 30, report)
  rangeReporter()('a', null, 30, report)
  expect(report.mock.calls).toEqual([
    ['a', 0, 13],
    ['b', 0, 13],
    ['a', 0, 0],
    ['a', 0, 0],
  ])
})
