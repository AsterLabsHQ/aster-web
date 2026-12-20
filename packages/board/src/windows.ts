import {
  windowRange,
  type Bounds,
  type WindowItem,
  type WindowPosition,
} from '@aster/grid'
import type { BoardList, BoardProps } from './types'

type ReadingWindow = {
  readonly items: readonly Pick<WindowItem, 'index' | 'start' | 'end'>[]
  readonly cards: ReadonlyMap<number, { readonly id: string } | undefined>
  readonly source: BoardProps['getCard']
  readonly count: number
}

function findAnchor(
  columnId: string,
  previous: ReadingWindow,
  offset: number,
  height: number,
  locate: BoardProps['locateCard'],
): WindowPosition | undefined {
  if (offset <= 0) return
  let loaded = false
  for (const item of previous.items) {
    if (item.end <= offset || item.start >= offset + height) continue
    const card = previous.cards.get(item.index)
    if (!card) continue
    loaded = true
    const place = locate(card.id)
    if (place?.columnId === columnId)
      return { index: place.index, top: item.start - offset }
  }
  // Skeletons still need the usual height compensation on load.
  if (loaded) return { offset }
}

export function readingPosition() {
  let previous: ReadingWindow | undefined
  let anchor: WindowPosition | undefined
  let restored: number | undefined
  return (
    columnId: string,
    next: ReadingWindow,
    offset: number,
    height: number,
    locate: BoardProps['locateCard'],
    restore: (position: WindowPosition) => number,
  ) => {
    // Keep the same edge as estimates turn into measurements, until the reader scrolls.
    if (offset !== restored) anchor = undefined
    if (
      previous &&
      (previous.source !== next.source || previous.count !== next.count)
    )
      anchor = findAnchor(columnId, previous, offset, height, locate)
    previous = next
    if (anchor) restored = restore(anchor)
  }
}

export const extraCards = 4

export function cardRange(range: Bounds | null, count: number) {
  return range ? windowRange(range, count, extraCards) : { start: 0, end: 0 }
}

export function rangeReporter() {
  const previous = new Map<string, ReturnType<typeof cardRange>>()
  return (
    id: string,
    range: Bounds | null,
    count: number,
    report: BoardProps['onRangeChange'],
    source?: (
      list: BoardList,
      start: number,
      end: number,
    ) => { first: number; last: number },
  ) => {
    const visible = cardRange(range, count)
    const mapped = source?.({ columnId: id }, visible.start, visible.end)
    const next = mapped ? { start: mapped.first, end: mapped.last } : visible
    const last = previous.get(id)
    if (last?.start === next.start && last.end === next.end) return
    previous.set(id, next)
    report({ columnId: id }, next.start, next.end)
  }
}

// Compare the midpoint in viewport coordinates, including partially visible cards.
export function neighbor(
  items: readonly Pick<WindowItem, 'start' | 'end' | 'index'>[],
  height: number,
) {
  let nearest = 0
  let distance = Infinity
  for (const item of items) {
    const delta = Math.abs((item.start + item.end) / 2 - height)
    if (delta < distance) {
      nearest = item.index
      distance = delta
    }
  }
  return nearest
}
