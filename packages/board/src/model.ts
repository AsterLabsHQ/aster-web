import { setRows, type GridSelection } from '@aster/grid'
import type { BoardColumn, BoardProps } from './types'

export type Active = {
  readonly columnId: string
  readonly index: number
  readonly id: string | undefined
}

export function activeAt(
  column: BoardColumn,
  index: number,
  getCardId: BoardProps['getCardId'],
): Active {
  const position = column.collapsed
    ? -1
    : Math.min(column.count - 1, Math.max(0, index))
  return {
    columnId: column.id,
    index: position,
    id: position < 0 ? undefined : getCardId(column.id, position),
  }
}

export function reconcileActive(
  active: Active | undefined,
  columns: readonly BoardColumn[],
  getCardId: BoardProps['getCardId'],
  locateCard: BoardProps['locateCard'],
): Active | undefined {
  const first = columns[0]
  if (!first) return
  if (!active) return activeAt(first, 0, getCardId)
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
    ? activeAt(origin, active.index, getCardId)
    : activeAt(first, 0, getCardId)
}

export function selectRange(
  selection: GridSelection,
  anchor: Active | undefined,
  target: Active,
  getCardId: BoardProps['getCardId'],
  total: number,
): GridSelection {
  if (target.index < 0) return selection
  const from =
    anchor?.columnId === target.columnId && anchor.index >= 0
      ? anchor.index
      : target.index
  const start = Math.min(from, target.index)
  const end = Math.max(from, target.index) + 1
  const ids: string[] = []
  for (let index = start; index < end; index++)
    ids.push(getCardId(target.columnId, index))
  return setRows(selection, ids, true, total)
}
