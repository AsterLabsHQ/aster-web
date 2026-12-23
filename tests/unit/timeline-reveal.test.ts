import { expect, it, vi } from 'vitest'
import { createRevealTracker } from '../../packages/timeline/src/reveal'

const none = { key: '|-1|', row: -1, loaded: false }
const empty = { key: '|0|', row: 0, loaded: false }
const first = { key: '|0|a', row: 0, loaded: true }
const second = { key: '|1|b', row: 1, loaded: true }

it('keeps the view while the first bar arrives', () => {
  const reveal = vi.fn()
  const tracker = createRevealTracker()
  tracker.stay(none)
  for (const target of [none, empty, first])
    tracker.sync(true, true, target, 2, reveal)
  expect(reveal).not.toHaveBeenCalled()
  tracker.sync(true, true, second, 2, reveal)
  expect(reveal).toHaveBeenCalledTimes(1)
})

it('follows a move to another row before the first bar arrives', () => {
  const reveal = vi.fn()
  const tracker = createRevealTracker()
  tracker.stay(empty)
  tracker.sync(true, true, second, 2, reveal)
  expect(reveal).toHaveBeenCalledTimes(1)
  tracker.sync(true, true, first, 2, reveal)
  expect(reveal).toHaveBeenCalledTimes(2)
})

it('shows the active bar of a chart that appears', () => {
  const reveal = vi.fn()
  const tracker = createRevealTracker()
  tracker.sync(false, false, first, 2, reveal)
  tracker.sync(true, false, first, 2, reveal)
  expect(reveal).not.toHaveBeenCalled()
  tracker.sync(true, true, first, 2, reveal)
  expect(reveal).toHaveBeenCalledTimes(1)
})

it('waits only for the row that becomes active on its own', () => {
  const reveal = vi.fn()
  const tracker = createRevealTracker()
  tracker.stay(none)
  tracker.sync(true, true, second, 2, reveal)
  expect(reveal).toHaveBeenCalledTimes(1)
})

it('no longer waits after a choice, a hidden chart or an empty row', () => {
  const later = { key: 'next|0|c', row: 0, loaded: true }
  const other = { key: '|2|d', row: 2, loaded: true }
  type Tracker = ReturnType<typeof createRevealTracker>
  const ends: ((tracker: Tracker, reveal: () => void) => void)[] = [
    (tracker, reveal) => {
      tracker.mark(true, other.key)
      tracker.sync(true, true, other, 3, reveal)
    },
    (tracker, reveal) => {
      tracker.sync(false, false, empty, 3, reveal)
    },
    (tracker, reveal) => {
      tracker.sync(true, true, { ...empty, loaded: true }, 3, reveal)
    },
    (tracker) => {
      tracker.follow()
    },
  ]
  for (const end of ends) {
    const reveal = vi.fn()
    const tracker = createRevealTracker()
    tracker.stay(empty)
    end(tracker, reveal)
    expect(reveal).not.toHaveBeenCalled()
    tracker.sync(true, true, later, 3, reveal)
    expect(reveal).toHaveBeenCalledTimes(1)
  }
})
