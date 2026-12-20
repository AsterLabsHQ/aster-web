import { windowRange, type Bounds, type WindowItem } from '@aster/grid'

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
    report: (id: string, start: number, end: number) => void,
  ) => {
    const next = cardRange(range, count)
    const last = previous.get(id)
    if (last?.start === next.start && last.end === next.end) return
    previous.set(id, next)
    report(id, next.start, next.end)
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
