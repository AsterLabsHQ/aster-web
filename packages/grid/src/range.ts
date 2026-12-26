import type { Cell } from './navigation'
import { rowLimit as limit } from './worker/limits'
import type { GridCommonProps } from './types'

export type RangeSource<Row> = Pick<
  GridCommonProps<Row>,
  'columns' | 'rowCount' | 'getRow'
> & { readonly resultKey?: string | undefined }

export type Corner = {
  readonly rowId: string
  readonly groupId?: string | undefined
  readonly columnId: string
  readonly resultKey: string | undefined
}

export type Cursor = Cell & { identity?: Corner | undefined }

export function* rowIndices(count: number) {
  for (let index = 0; index < count; index++) yield index
}

export function resolveRowById<Row>(
  snapshot: Pick<RangeSource<Row>, 'rowCount' | 'getRow'> & {
    readonly loadedRowIndices: Iterable<number>
  },
  rowId: string,
  hintIndex: number,
  groupId?: string,
): { readonly rowIndex: number; readonly row: Row } | undefined {
  if (hintIndex >= 0 && hintIndex < snapshot.rowCount) {
    const direct = snapshot.getRow(hintIndex)
    if (
      direct?.kind === 'item' &&
      direct.id === rowId &&
      direct.groupId === groupId
    )
      return { rowIndex: hintIndex, row: direct.row }
  }
  for (const index of snapshot.loadedRowIndices) {
    if (index === hintIndex || index < 0 || index >= snapshot.rowCount) continue
    const candidate = snapshot.getRow(index)
    if (
      candidate?.kind === 'item' &&
      candidate.id === rowId &&
      candidate.groupId === groupId
    )
      return { rowIndex: index, row: candidate.row }
  }
  return undefined
}

export function resolveCursor<Row>(
  source: RangeSource<Row>,
  cursor: Cursor,
  embedded: boolean,
): Cursor | undefined {
  const { identity } = cursor
  if (!identity || identity.resultKey !== source.resultKey) return
  const column =
    source.columns.findIndex((field) => field.id === identity.columnId) + 1
  if (column === 0) return
  // An embedded grid follows the active row supplied by the other pane.
  const loadedRowIndices = embedded ? [] : rowIndices(source.rowCount)
  const match = resolveRowById(
    { ...source, loadedRowIndices },
    identity.rowId,
    cursor.row,
    identity.groupId,
  )
  if (match) return { row: match.rowIndex, column, identity }
}

export type CellRange = {
  readonly far: Cell
  readonly top: number
  readonly bottom: number
  readonly left: number
  readonly right: number
  readonly rows: number
}

export function corner<Row>(
  source: RangeSource<Row>,
  { row, column }: Cell,
): Corner | undefined {
  if (row < 0 || row >= source.rowCount || column < 1) return
  const display = source.getRow(row)
  const field = source.columns.at(column - 1)
  if (display?.kind !== 'item' || !field) return
  return {
    rowId: display.id,
    groupId: display.groupId,
    columnId: field.id,
    resultKey: source.resultKey,
  }
}

function rectangle(
  anchor: Cell,
  far: Cell,
  rows: number,
): CellRange | undefined {
  if (anchor.row === far.row && anchor.column === far.column) return
  return {
    far,
    top: Math.min(anchor.row, far.row),
    bottom: Math.max(anchor.row, far.row),
    left: Math.min(anchor.column, far.column),
    right: Math.max(anchor.column, far.column),
    rows,
  }
}

// Groups count towards the display limit but have no cells to copy or announce.
function* loadedItems<Row>(
  source: RangeSource<Row>,
  start: number,
  step: number,
) {
  let rows = 1
  for (let distance = 1; distance < limit; distance++) {
    const row = start + step * distance
    if (row < 0 || row >= source.rowCount) return
    const display = source.getRow(row)
    if (!display) return
    if (display.kind === 'item')
      yield { row, id: display.id, groupId: display.groupId, rows: ++rows }
  }
}

export function resolveRange<Row>(
  source: RangeSource<Row>,
  anchor: Cell,
  far: Corner | undefined,
): CellRange | undefined {
  if (!far || far.resultKey !== source.resultKey) return
  const start = corner(source, anchor)
  if (!start) return
  const column =
    source.columns.findIndex((field) => field.id === far.columnId) + 1
  if (column === 0) return
  if (start.rowId === far.rowId && start.groupId === far.groupId)
    return rectangle(anchor, { row: anchor.row, column }, 1)
  for (const step of [1, -1]) {
    for (const item of loadedItems(source, anchor.row, step)) {
      if (item.id === far.rowId && item.groupId === far.groupId)
        return rectangle(anchor, { row: item.row, column }, item.rows)
    }
  }
}

export function extendRange<Row>(
  source: RangeSource<Row>,
  anchor: Cell,
  target: Cell,
): CellRange | undefined {
  if (!corner(source, anchor)) return
  const column = Math.max(1, Math.min(source.columns.length, target.column))
  let row = anchor.row
  let rows = 1
  const step = Math.sign(target.row - anchor.row)
  if (step !== 0) {
    for (const item of loadedItems(source, anchor.row, step)) {
      if ((item.row - target.row) * step > 0) break
      row = item.row
      rows = item.rows
      if (row === target.row) break
    }
  }
  return rectangle(anchor, { row, column }, rows)
}

export function moveRange<Row>(
  source: RangeSource<Row>,
  anchor: Cell,
  current: CellRange | undefined,
  key: string,
  ctrl: boolean,
  page: number,
) {
  const { row, column } = current?.far ?? anchor
  switch (key) {
    case 'Home':
    case 'ArrowLeft':
      return extendRange(source, anchor, {
        row,
        column: key === 'Home' || ctrl ? 1 : column - 1,
      })
    case 'End':
    case 'ArrowRight':
      return extendRange(source, anchor, {
        row,
        column: key === 'End' || ctrl ? source.columns.length : column + 1,
      })
    case 'ArrowUp':
    case 'ArrowDown':
    case 'PageUp':
    case 'PageDown': {
      const step = key.endsWith('Up') ? -1 : 1
      const paging = key.startsWith('Page')
      let target =
        ctrl && !paging
          ? anchor.row + step * limit
          : row + step * (paging ? page : 1)
      // Land past a group even when shrinking towards the anchor.
      while (
        target >= 0 &&
        target < source.rowCount &&
        Math.abs(target - anchor.row) < limit &&
        source.getRow(target)?.kind === 'group'
      )
        target += step
      return extendRange(source, anchor, { row: target, column })
    }
    default:
      return current
  }
}

export type Band = {
  readonly handle?: boolean
  readonly filling?: boolean
  readonly left: number
  readonly right: number
  readonly top: boolean
  readonly bottom: boolean
}

export function rangeBand<Row>(
  source: RangeSource<Row>,
  range: CellRange | undefined,
  row: number,
): Band | undefined {
  if (
    !range ||
    row < range.top ||
    row > range.bottom ||
    source.getRow(row)?.kind !== 'item'
  )
    return
  return {
    left: range.left,
    right: range.right,
    top: row === range.top || source.getRow(row - 1)?.kind === 'group',
    bottom: row === range.bottom || source.getRow(row + 1)?.kind === 'group',
  }
}

export function rangeEdges(band: Band | undefined, column: number) {
  if (!band || column < band.left || column > band.right) return
  return {
    left: column === band.left,
    right: column === band.right,
    top: band.top,
    bottom: band.bottom,
  }
}
