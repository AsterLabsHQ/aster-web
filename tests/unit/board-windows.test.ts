import { expect, it, vi } from 'vitest'
import {
  cardRange,
  neighbor,
  rangeReporter,
  readingPosition,
} from '../../packages/board/src/windows'

const previous = {
  items: [
    { index: 0, start: 0, end: 70 },
    { index: 1, start: 70, end: 180 },
    { index: 2, start: 180, end: 300 },
    { index: 3, start: 300, end: 420 },
  ],
  cards: new Map(['a', 'b', 'c', 'd'].map((id, index) => [index, { id }])),
  count: 4,
  source: () => undefined,
}

it('pins the partially visible card through a reorder and new measurements until a scroll', () => {
  const keep = readingPosition()
  const locate = vi.fn(() => ({ columnId: 'open', index: 2 }))
  const restore = vi.fn(() => 245).mockReturnValueOnce(220)
  keep('open', previous, 110, 190, locate, restore)
  const next = { ...previous, source: () => undefined }
  keep('open', next, 110, 190, locate, restore)
  keep('open', next, 220, 190, locate, restore)
  keep('open', next, 250, 190, locate, restore)
  expect(locate.mock.calls).toEqual([['b']])
  expect(restore.mock.calls).toEqual([
    [{ index: 2, top: -40 }],
    [{ index: 2, top: -40 }],
  ])
})

it('uses the next visible card after a removal or move out of the column', () => {
  for (const missing of [undefined, { columnId: 'closed', index: 0 }]) {
    const keep = readingPosition()
    const locate = vi.fn((id: string) =>
      id === 'b' ? missing : { columnId: 'open', index: 1 },
    )
    const restore = vi.fn(() => 0)
    keep('open', previous, 110, 190, locate, restore)
    keep('open', { ...previous, count: 3 }, 110, 190, locate, restore)
    expect(locate.mock.calls).toEqual([['b'], ['c']])
    expect(restore.mock.calls).toEqual([[{ index: 1, top: 70 }]])
  }
})

it('leaves the top alone and never anchors to overscan or unloaded cards', () => {
  for (const offset of [0, 70]) {
    const keep = readingPosition()
    const locate = vi.fn(() => undefined)
    const restore = vi.fn(() => 0)
    const cards = new Map(previous.cards)
    cards.delete(1)
    keep('open', { ...previous, cards }, offset, 230, locate, restore)
    keep('open', { ...previous, count: 5 }, offset, 230, locate, restore)
    expect(locate.mock.calls).toEqual(offset === 0 ? [] : [['c']])
    expect(restore.mock.calls).toEqual(offset === 0 ? [] : [[{ offset }]])
  }
})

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
    [{ columnId: 'a' }, 0, 13],
    [{ columnId: 'b' }, 0, 13],
    [{ columnId: 'a' }, 0, 0],
    [{ columnId: 'a' }, 0, 0],
  ])
})
