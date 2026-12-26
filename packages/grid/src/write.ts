import { compareDates, isValidDate, type CalendarDate } from '@aster/ui'
import { cellKey } from './cell-errors'
import type {
  DisplayRow,
  GridCellCommit,
  GridCellStatus,
  GridColumn,
  GridColumnEdit,
  GridDateRangeValue,
  GridOptionsEdit,
  GridPerson,
  GridSkippedCell,
} from './types'

type Value = GridCellCommit['value']

export type Proposal = {
  readonly rowIndex: number
  readonly columnIndex: number
  readonly value: Value | undefined
  readonly session?: Pick<
    GridCellCommit,
    'rowId' | 'columnId' | 'kind' | 'previous'
  >
}

export type WriteSnapshot<Row> = {
  readonly enabled: boolean
  readonly columns: readonly GridColumn<Row>[]
  readonly getRow: (index: number) => DisplayRow<Row> | undefined
  readonly canEdit: ((row: Row, columnId: string) => boolean) | undefined
  readonly cellStatus:
    ((rowId: string, columnId: string) => GridCellStatus) | undefined
}

export function assertValidMaxLength(maxLength: number | undefined): void {
  if (
    maxLength !== undefined &&
    (!Number.isInteger(maxLength) || maxLength < 1)
  )
    throw new RangeError('GRID_EDIT_MAX_LENGTH')
}

export function isCommitPending(status: GridCellStatus) {
  return status === 'pending'
}

export function editableColumn<Row>(
  snapshot: WriteSnapshot<Row>,
  row: Row,
  column: GridColumn<Row>,
) {
  if (
    !snapshot.enabled ||
    !column.edit ||
    snapshot.canEdit?.(row, column.id) !== true
  )
    return undefined
  return column.edit
}

export function clearValue<Row>(
  edit: GridColumnEdit<Row> | undefined,
): Value | undefined {
  if (!edit) return undefined
  switch (edit.kind) {
    case 'text':
      return ''
    case 'dateRange':
      return {}
    case 'options':
    case 'person':
      return edit.multiple === true ? [] : null
  }
}

export function canClear<Row>(edit: GridColumnEdit<Row>) {
  if (edit.kind === 'text') return true
  return edit.allowClear ?? edit.kind === 'dateRange'
}

export function enabledChoice<Row>(edit: GridOptionsEdit<Row>, id: string) {
  return edit.choices.some(
    (choice) => choice.id === id && choice.disabled !== true,
  )
}

export function keyOf(item: string | GridPerson | undefined) {
  return typeof item === 'string' ? item : item?.memberId
}

function sameDay(a: CalendarDate | undefined, b: CalendarDate | undefined) {
  return a && b
    ? a.year === b.year && a.month === b.month && a.day === b.day
    : a === b
}

export function sameValue(a: Value, b: Value): boolean {
  if (Object.is(a, b)) return true
  if (
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    a === null ||
    b === null
  )
    return false
  if ('memberId' in a || 'memberId' in b)
    return 'memberId' in a && 'memberId' in b && a.memberId === b.memberId
  if (!('length' in a) || !('length' in b))
    return (
      !('length' in a) &&
      !('length' in b) &&
      sameDay(a.start, b.start) &&
      sameDay(a.end, b.end)
    )
  return (
    a.length === b.length &&
    a.every((item, i) => keyOf(item) === keyOf(b.at(i)))
  )
}

function isRange(value: Value): value is GridDateRangeValue {
  return (
    typeof value === 'object' &&
    value !== null &&
    !('length' in value) &&
    !('memberId' in value)
  )
}

function isPerson(value: Value): value is GridPerson {
  return typeof value === 'object' && value !== null && 'memberId' in value
}

function isList(
  value: Value,
): value is readonly string[] | readonly GridPerson[] {
  return typeof value === 'object' && value !== null && 'length' in value
}

function isIds(value: Value): value is readonly string[] {
  return isList(value) && value.every((item) => typeof item === 'string')
}

function isPeople(value: Value): value is readonly GridPerson[] {
  return isList(value) && value.every(isPerson)
}

function validDay(date: CalendarDate | undefined) {
  return !date || (date.year >= 0 && date.year <= 9999 && isValidDate(date))
}

function unique(items: readonly string[] | readonly GridPerson[]) {
  return new Set(items.map(keyOf)).size === items.length
}

export function checkValue<Row>(
  edit: GridColumnEdit<Row>,
  value: Value,
  previous: Value,
) {
  switch (edit.kind) {
    case 'text':
      assertValidMaxLength(edit.maxLength)
      if (
        typeof value !== 'string' ||
        typeof previous !== 'string' ||
        (edit.maxLength !== undefined && value.length > edit.maxLength)
      )
        return
      return {
        change: { kind: 'text', value, previous } as const,
        message: edit.validate?.(value),
      }
    case 'dateRange': {
      if (!isRange(value) || !isRange(previous)) return
      const { start, end } = value
      if (
        !validDay(start) ||
        !validDay(end) ||
        (start && end && compareDates(start, end) > 0) ||
        (edit.single === true && end !== undefined) ||
        (!start && !end && !canClear(edit))
      )
        return
      return {
        change: { kind: 'dateRange', value, previous } as const,
        message: edit.validate?.(value),
      }
    }
    case 'options': {
      if (edit.multiple === true) {
        if (
          !isIds(value) ||
          !isIds(previous) ||
          (!value.length && !canClear(edit)) ||
          !unique(value) ||
          !value.every((id) => previous.includes(id) || enabledChoice(edit, id))
        )
          return
        return {
          change: { kind: 'options-multiple', value, previous } as const,
          message: edit.validate?.(value),
        }
      }
      if (
        (previous !== null && typeof previous !== 'string') ||
        (value !== null && typeof value !== 'string') ||
        (value === null ? !canClear(edit) : !enabledChoice(edit, value))
      )
        return
      return {
        change: { kind: 'options-single', value, previous } as const,
        message: edit.validate?.(value),
      }
    }
    case 'person': {
      if (edit.multiple === true) {
        if (
          !isPeople(value) ||
          !isPeople(previous) ||
          (!value.length && !canClear(edit)) ||
          !unique(value)
        )
          return
        return {
          change: { kind: 'person-multiple', value, previous } as const,
          message: edit.validate?.(value),
        }
      }
      if (
        (previous !== null && !isPerson(previous)) ||
        (value !== null && !isPerson(value)) ||
        (value === null && !canClear(edit))
      )
        return
      return {
        change: { kind: 'person-single', value, previous } as const,
        message: edit.validate?.(value),
      }
    }
  }
}

export function write<Row>(
  snapshot: WriteSnapshot<Row>,
  proposals: readonly Proposal[],
) {
  const cells: GridCellCommit[] = []
  const skipped: GridSkippedCell[] = []
  const seen = new Map<string, Proposal['value']>()
  const conflicts = new Set<string>()
  for (const { rowIndex, columnIndex, value, session } of proposals) {
    if (columnIndex < 1 || rowIndex < 0) continue
    const column = snapshot.columns.at(columnIndex - 1)
    const display = snapshot.getRow(rowIndex)
    if (!column || display?.kind !== 'item') continue
    const rowId = display.id
    const columnId = column.id
    // A multi-value group can show the very same cell twice in a paste.
    const key = cellKey(rowId, columnId)
    if (seen.has(key)) {
      const earlier = seen.get(key)
      if (
        earlier !== value &&
        (earlier === undefined ||
          value === undefined ||
          !sameValue(earlier, value))
      )
        conflicts.add(key)
      continue
    }
    seen.set(key, value)
    if (session && (session.rowId !== rowId || session.columnId !== columnId))
      continue
    const edit = editableColumn(snapshot, display.row, column)
    if (!edit) {
      skipped.push({ rowId, columnId, reason: 'read-only' })
      continue
    }
    if (isCommitPending(snapshot.cellStatus?.(rowId, columnId))) {
      skipped.push({ rowId, columnId, reason: 'pending' })
      continue
    }
    // A dirty editor retains the baseline it opened with across server updates.
    const previous = session ? session.previous : edit.value(display.row)
    if (value !== undefined && sameValue(value, previous)) continue
    const checked =
      value === undefined ? undefined : checkValue(edit, value, previous)
    if (
      !checked ||
      checked.message !== undefined ||
      (session && session.kind !== checked.change.kind)
    ) {
      skipped.push({
        rowId,
        columnId,
        reason: 'invalid',
        message: checked?.message,
      })
      continue
    }
    cells.push({ rowId, columnId, ...checked.change })
  }
  if (conflicts.size === 0) return { cells, skipped }
  return {
    cells: cells.filter(({ rowId, columnId }) => {
      if (!conflicts.has(cellKey(rowId, columnId))) return true
      skipped.push({ rowId, columnId, reason: 'invalid' })
      return false
    }),
    skipped,
  }
}
