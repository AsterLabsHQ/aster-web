import type { DisplayRow, GridColumn, GridSkippedCell } from './types'
import { columnKind } from './clipboard'
import type { Cell } from './navigation'
import { corner, extendRange, type CellRange, type RangeSource } from './range'
import { clearValue, sameValue, type Proposal } from './write'
import { rowLimit } from './worker/limits'

export type Bounds = Pick<CellRange, 'top' | 'bottom' | 'left' | 'right'>

export function clearCells<Row>(
  source: RangeSource<Row>,
  anchor: Cell,
  range: CellRange | undefined,
) {
  const proposals: Proposal[] = []
  if (!corner(source, anchor)) return proposals
  const { top, bottom, left, right } = range ?? {
    top: anchor.row,
    bottom: anchor.row,
    left: anchor.column,
    right: anchor.column,
  }
  for (let rowIndex = top; rowIndex <= bottom; rowIndex++) {
    if (source.getRow(rowIndex)?.kind !== 'item') continue
    for (let columnIndex = left; columnIndex <= right; columnIndex++)
      proposals.push({
        rowIndex,
        columnIndex,
        value: clearValue(source.columns.at(columnIndex - 1)?.edit),
      })
  }
  return proposals
}

export function fillRange<Row>(
  source: RangeSource<Row>,
  range: CellRange,
  row: number,
) {
  if (row >= range.top && row <= range.bottom) return
  const extended = extendRange(
    source,
    { row: row < range.top ? range.bottom : range.top, column: range.left },
    { row, column: range.right },
  )
  if (extended && extended.rows > range.rows) return extended
}

export function fillCells<Row>(
  source: RangeSource<Row>,
  range: CellRange,
  extended?: CellRange,
) {
  const proposals: Proposal[] = []
  const up = extended !== undefined && extended.top < range.top
  const step = up ? -1 : 1
  const pattern: Row[] = []
  const start = up ? range.bottom : range.top
  const end = extended ? (up ? range.top : range.bottom) : range.top
  for (let i = start; (i - end) * step <= 0; i += step) {
    const item = source.getRow(i)
    if (item?.kind === 'item') pattern.push(item.row)
  }
  const limit = up ? extended.top : (extended?.bottom ?? range.bottom)
  let index = 0
  for (
    let rowIndex = end + step;
    (rowIndex - limit) * step <= 0;
    rowIndex += step
  ) {
    if (source.getRow(rowIndex)?.kind !== 'item') continue
    const from = pattern[index++ % pattern.length]
    if (from === undefined) continue
    for (
      let columnIndex = range.left;
      columnIndex <= range.right;
      columnIndex++
    )
      proposals.push({
        rowIndex,
        columnIndex,
        value: source.columns.at(columnIndex - 1)?.edit?.value(from),
      })
  }
  return proposals
}

function sameColumn<Row>(before: GridColumn<Row>, after: GridColumn<Row>) {
  if (
    before.id !== after.id ||
    columnKind(before) !== columnKind(after) ||
    Boolean(before.edit) !== Boolean(after.edit)
  )
    return false
  const a = before.edit,
    b = after.edit
  if (a?.kind !== 'options' || b?.kind !== 'options' || a.choices === b.choices)
    return true
  const labels = new Map(b.choices.map((choice) => [choice.id, choice.label]))
  return (
    a.choices.length === b.choices.length &&
    a.choices.every(({ id, label }) => labels.get(id) === label)
  )
}

export function sameSelection<Row>(
  source: RangeSource<Row>,
  anchor: Cell,
  range: CellRange | undefined,
  latest: RangeSource<Row>,
  active: Cell,
  selected: CellRange | undefined,
) {
  function matches(a: Cell, b: Cell) {
    const first = corner(source, a),
      last = corner(latest, b)
    return (
      a.row === b.row &&
      a.column === b.column &&
      first !== undefined &&
      first.rowId === last?.rowId &&
      first.groupId === last.groupId &&
      first.columnId === last.columnId
    )
  }
  return (
    matches(anchor, active) &&
    (range && selected ? matches(range.far, selected.far) : range === selected)
  )
}

// Capture the loaded window before parsing leaves the main thread.
export function pasteWindow<Row>(
  source: RangeSource<Row>,
  top: number,
  left: number,
) {
  const rows: DisplayRow<Row>[] = []
  for (let i = top; i < Math.min(source.rowCount, top + rowLimit); i++) {
    const item = source.getRow(i)
    if (!item) break
    rows.push(item)
  }
  const captured = {
    ...source,
    getRow: (index: number) => (index < top ? undefined : rows.at(index - top)),
  }
  function unchanged(latest: RangeSource<Row>, { bottom, right }: Bounds) {
    if (latest.resultKey !== source.resultKey || bottom >= latest.rowCount)
      return false
    for (let i = left - 1; i < right; i++) {
      const before = source.columns.at(i),
        after = latest.columns.at(i)
      if (!before || !after || !sameColumn(before, after)) return false
    }
    for (let row = top; row <= bottom; row++) {
      const before = captured.getRow(row)
      const after = latest.getRow(row)
      if (
        !before ||
        !after ||
        before.id !== after.id ||
        before.kind !== after.kind
      )
        return false
      if (before.kind !== 'item' || after.kind !== 'item') continue
      if (before.groupId !== after.groupId) return false
      for (let i = left - 1; i < right; i++) {
        const a = source.columns.at(i),
          b = latest.columns.at(i)
        if (
          a?.edit &&
          b?.edit &&
          !sameValue(a.edit.value(before.row), b.edit.value(after.row))
        )
          return false
      }
    }
    return true
  }
  function captureValues() {
    const columns = source.columns.slice(left - 1)
    const originals = rows.map((item) =>
      item.kind === 'item'
        ? {
            id: item.id,
            values: columns.map((column) => column.edit?.value(item.row)),
          }
        : undefined,
    )
    return (latest: RangeSource<Row>, proposed: readonly Proposal[]) => {
      const indices = new Map(
        latest.columns.map((column, i) => [column.id, i + 1]),
      )
      const fields = columns.map((column) => {
        const index = indices.get(column.id)
        const current =
          index === undefined ? undefined : latest.columns.at(index - 1)
        return current && index !== undefined && sameColumn(column, current)
          ? { index, current }
          : undefined
      })
      const changed: GridSkippedCell[] = []
      const proposals: Proposal[] = []
      let positions: Map<string, number> | undefined
      function locate(id: string, index: number) {
        if (positions) return positions.get(id)
        if (index < latest.rowCount && latest.getRow(index)?.id === id)
          return index
        // Only a moved or missing row needs a search beyond the paste window.
        positions = new Map()
        const wanted = new Set(originals.map((row) => row?.id))
        for (let i = 0; i < latest.rowCount; i++) {
          const item = latest.getRow(i)
          if (item?.kind === 'item' && wanted.has(item.id))
            positions.set(item.id, i)
        }
        return positions.get(id)
      }
      let moved = false
      for (const proposal of proposed) {
        const original = originals.at(proposal.rowIndex - top)
        const offset = proposal.columnIndex - left
        const column = columns.at(offset)
        if (!original || !column) continue
        const field = fields.at(offset)
        const rowIndex = locate(original.id, proposal.rowIndex)
        const item =
          rowIndex === undefined ? undefined : latest.getRow(rowIndex)
        const previous = original.values.at(offset)
        if (
          rowIndex !== proposal.rowIndex ||
          field?.index !== proposal.columnIndex
        )
          moved = true
        if (
          !field ||
          rowIndex === undefined ||
          item?.kind !== 'item' ||
          item.id !== original.id ||
          (field.current.edit &&
            (previous === undefined ||
              !sameValue(previous, field.current.edit.value(item.row))))
        ) {
          changed.push({
            rowId: original.id,
            columnId: column.id,
            reason: 'changed',
          })
        } else
          proposals.push({
            rowIndex,
            columnIndex: field.index,
            value: proposal.value,
          })
      }
      return { proposals, changed, moved }
    }
  }
  return { captured, unchanged, captureValues }
}
