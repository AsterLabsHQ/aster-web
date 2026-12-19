import type { DisplayRow } from './types'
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
      const a = source.columns.at(i)?.edit,
        b = latest.columns.at(i)?.edit
      const before = source.columns.at(i),
        after = latest.columns.at(i)
      if (
        !before ||
        !after ||
        before.id !== after.id ||
        columnKind(before) !== columnKind(after) ||
        Boolean(a) !== Boolean(b)
      )
        return false
      if (
        a?.kind === 'options' &&
        b?.kind === 'options' &&
        (a.choices.length !== b.choices.length ||
          a.choices.some(({ id, label }, j) => {
            const choice = b.choices.at(j)
            return id !== choice?.id || label !== choice.label
          }))
      )
        return false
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
      if (!Object.is(before.row, after.row)) return false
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
  return { captured, unchanged }
}
