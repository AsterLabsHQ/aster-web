import { editableColumn, isCommitPending } from './write'
import type { GridColumn, GridColumnEdit } from './types'
import type { GridEditSnapshot } from './edit-session'

type EditableCell<Row> = {
  readonly rowId: string
  readonly groupId: string | undefined
  readonly row: Row
  readonly column: GridColumn<Row>
  readonly edit: GridColumnEdit<Row>
}

export function resolveEditableCell<Row>(
  snapshot: GridEditSnapshot<Row>,
  rowIndex: number,
  columnIndex: number,
): EditableCell<Row> | undefined {
  if (rowIndex < 0 || rowIndex >= snapshot.rowCount) return undefined
  if (columnIndex < 1 || columnIndex > snapshot.columns.length) return undefined
  const column = snapshot.columns.at(columnIndex - 1)
  if (!column) return undefined
  const display = snapshot.getRow(rowIndex)
  if (display?.kind !== 'item') return undefined
  const edit = editableColumn(snapshot, display.row, column)
  if (!edit) return undefined
  return {
    rowId: display.id,
    groupId: display.groupId,
    row: display.row,
    column,
    edit,
  }
}

export function isCellEditable<Row>(
  snapshot: GridEditSnapshot<Row>,
  rowIndex: number,
  columnIndex: number,
): boolean {
  return resolveEditableCell(snapshot, rowIndex, columnIndex) !== undefined
}

export function canStartEditing<Row>(
  snapshot: GridEditSnapshot<Row>,
  rowIndex: number,
  columnIndex: number,
): boolean {
  const cell = resolveEditableCell(snapshot, rowIndex, columnIndex)
  if (cell === undefined) return false
  return !isCommitPending(snapshot.cellStatus?.(cell.rowId, cell.column.id))
}
