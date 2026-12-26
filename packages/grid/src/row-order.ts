import { isSelected, type GridSelection } from './row-selection'
import type { GridCommonProps } from './types'

type Rows = Pick<GridCommonProps<unknown>, 'rowCount' | 'getRow'>

export type MovingRow = {
  readonly index: number
  readonly id: string
  readonly groupId: string | undefined
  readonly selection: GridSelection
}

export type RowAnchor = {
  readonly index: number
  readonly id: string
  readonly side: 'before' | 'after'
}

export function movingRow(
  rows: Rows,
  index: number,
  selection: GridSelection,
): MovingRow | undefined {
  if (index < 0 || index >= rows.rowCount) return
  const row = rows.getRow(index)
  if (row?.kind !== 'item') return
  const { id, groupId } = row
  return {
    index,
    id,
    groupId,
    selection: isSelected(selection, id)
      ? selection
      : { mode: 'some', ids: new Set([id]) },
  }
}

// The anchor has to survive removal of the moving rows from the project order.
export function rowDrop(
  rows: Rows,
  from: MovingRow,
  index: number,
  side: RowAnchor['side'],
): RowAnchor | undefined {
  if (index < 0 || index >= rows.rowCount) return
  const row = rows.getRow(index)
  if (
    row?.kind !== 'item' ||
    row.groupId !== from.groupId ||
    isSelected(from.selection, row.id)
  )
    return
  if (
    from.selection.mode === 'some' &&
    from.selection.ids.size === 1 &&
    index === from.index + (side === 'before' ? 1 : -1)
  )
    return
  return { index, id: row.id, side }
}

export function rowStep(
  rows: Rows,
  from: MovingRow,
  step: -1 | 1,
): RowAnchor | undefined {
  for (let i = from.index + step; i >= 0 && i < rows.rowCount; i += step) {
    const row = rows.getRow(i)
    if (row?.kind !== 'item' || row.groupId !== from.groupId) return
    if (!isSelected(from.selection, row.id))
      return { index: i, id: row.id, side: step < 0 ? 'before' : 'after' }
  }
}

export function placement({ side, id }: RowAnchor) {
  return side === 'before' ? { beforeId: id } : { afterId: id }
}
