import type { BoardList } from '@aster/board'
import { useState } from 'react'
import type { GroupRange } from './groups'

type Ranges = {
  readonly key: string
  readonly board: ReadonlyMap<string, GroupRange>
  readonly table: GroupRange
  readonly closed: readonly string[]
}
function empty(key: string): Ranges {
  return { key, board: new Map(), table: { start: 0, end: 0 }, closed: [] }
}

export function listKey({ columnId, laneId }: BoardList) {
  return JSON.stringify([columnId, laneId])
}

export function useRanges(key: string) {
  const [ranges, setRanges] = useState(() => empty(key))
  if (ranges.key !== key) setRanges(empty(key))
  function onCards(at: BoardList, start: number, end: number) {
    const place = listKey(at)
    setRanges((current) => {
      if (current.key !== key) return current
      const last = current.board.get(place)
      if (last?.start === start && last.end === end) return current
      if (!last && start === end) return current
      const next = new Map(current.board)
      if (start === end) next.delete(place)
      else next.set(place, { start, end })
      return { ...current, board: next }
    })
  }
  return { ranges, setRanges, onCards }
}
