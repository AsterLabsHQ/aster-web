import { listOf, sameList } from './lists'
import { selectionInterval } from '@aster/grid'
import type { BoardColumn, BoardProps, BoardList } from './types'

export type Active = BoardList & {
  readonly part?: 'lane' | 'more'
  readonly index: number
  readonly id: string | undefined
}

export function activeAt(
  column: BoardColumn,
  index: number,
  getCard: BoardProps['getCard'],
): Active {
  const position = column.collapsed
    ? -1
    : Math.min(column.count - 1, Math.max(0, index))
  return {
    columnId: column.id,
    index: position,
    id:
      position < 0 ? undefined : getCard({ columnId: column.id }, position)?.id,
  }
}

export function reconcileActive(
  active: Active | undefined,
  columns: readonly BoardColumn[],
  getCard: BoardProps['getCard'],
  locateCard: BoardProps['locateCard'],
): Active | undefined {
  const first = columns[0]
  if (!first) return
  if (!active) return activeAt(first, 0, getCard)
  if (active.id !== undefined) {
    const found = locateCard(active.id)
    if (found) {
      const destination = columns.find((column) => column.id === found.columnId)
      if (destination && !destination.collapsed) {
        if (active.columnId === found.columnId && active.index === found.index)
          return active
        return { columnId: found.columnId, index: found.index, id: active.id }
      }
      // Keep the identity while the strip has focus so reopening restores it.
      if (destination?.id === active.columnId)
        return active.index === -1 ? active : { ...active, index: -1 }
    }
  }
  const origin = columns.find((column) => column.id === active.columnId)
  return origin
    ? activeAt(origin, active.index, getCard)
    : activeAt(first, 0, getCard)
}

export function cardInterval(
  anchor: Active | undefined,
  target: Active,
  getCard: BoardProps['getCard'],
) {
  const from =
    anchor && sameList(anchor, target) && anchor.index >= 0
      ? anchor.index
      : target.index
  return selectionInterval(
    from,
    target.index,
    (index) => getCard(listOf(target), index)?.id,
  )
}
