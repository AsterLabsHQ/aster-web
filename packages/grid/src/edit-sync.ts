import { editableColumn, sameValue } from './write'
import { resolveRowById } from './range'
import {
  type ActiveSession,
  type EditTransition,
  type EditEffect,
  idleEditSession,
  type GridEditSnapshot,
} from './edit-session'
import { isDirty, readValue, validate } from './edit-draft'

function clampActiveRow(rowIndex: number, rowCount: number): number {
  return rowCount <= 0 ? -1 : Math.min(rowIndex, rowCount - 1)
}

function clampActiveColumn(columnIndex: number, columnCount: number): number {
  return Math.max(0, Math.min(columnIndex, columnCount - 1))
}

export function discardSession(
  session: ActiveSession,
  header: string,
  moveTo?: { readonly rowIndex: number; readonly columnIndex: number },
): EditTransition {
  const effects: EditEffect[] = []
  if (isDirty(session)) effects.push({ kind: 'announce-discarded', header })
  if (moveTo !== undefined)
    effects.push({
      kind: 'move-active',
      rowIndex: moveTo.rowIndex,
      columnIndex: moveTo.columnIndex,
    })
  if (session.focused)
    effects.push({ kind: 'focus-table', origin: session.origin })
  return { state: idleEditSession, effects }
}

export function syncActiveSession<Row>(
  session: ActiveSession,
  snapshot: GridEditSnapshot<Row>,
): EditTransition {
  if (!snapshot.enabled) return discardSession(session, session.header)

  if (snapshot.rowCount <= 0) {
    return discardSession(session, session.header, {
      rowIndex: -1,
      columnIndex: clampActiveColumn(session.columnIndex, snapshot.columnCount),
    })
  }

  const colOffset = snapshot.columns.findIndex((c) => c.id === session.columnId)
  const column = colOffset >= 0 ? snapshot.columns.at(colOffset) : undefined
  if (column?.edit === undefined) {
    const rowIndex = clampActiveRow(session.rowIndex, snapshot.rowCount)
    const columnIndex =
      rowIndex >= 0 && snapshot.getRow(rowIndex)?.kind === 'group'
        ? 0
        : clampActiveColumn(session.columnIndex, snapshot.columnCount)
    const needsClamp =
      rowIndex !== session.rowIndex || columnIndex !== session.columnIndex
    return discardSession(
      session,
      session.header,
      needsClamp ? { rowIndex, columnIndex } : undefined,
    )
  }

  const nextColumnIndex = colOffset + 1
  const resolved = resolveRowById(
    snapshot,
    session.rowId,
    session.rowIndex,
    session.groupId,
  )
  if (resolved === undefined) {
    const clampedRow = clampActiveRow(session.rowIndex, snapshot.rowCount)
    const clampedCol =
      clampedRow >= 0 && snapshot.getRow(clampedRow)?.kind === 'group'
        ? 0
        : clampActiveColumn(nextColumnIndex, snapshot.columnCount)
    return discardSession(session, column.header, {
      rowIndex: clampedRow,
      columnIndex: clampedCol,
    })
  }

  const moved =
    resolved.rowIndex !== session.rowIndex ||
    nextColumnIndex !== session.columnIndex

  if (!editableColumn(snapshot, resolved.row, column)) {
    return discardSession(
      session,
      column.header,
      moved
        ? { rowIndex: resolved.rowIndex, columnIndex: nextColumnIndex }
        : undefined,
    )
  }

  const incoming = readValue(
    column.edit,
    resolved.row,
    'query' in session ? session.query : undefined,
  )
  if (incoming.kind !== session.kind)
    return discardSession(session, column.header)
  const composing = session.kind === 'text' && session.composing
  const dirty = composing || isDirty(session)
  const underlyingDiffers = !sameValue(incoming.previous, session.previous)
  const nextUnderlyingChanged = underlyingDiffers && dirty
  let next = session
  if (underlyingDiffers && !dirty) next = { ...session, ...incoming }
  else if (
    session.kind === 'text' &&
    incoming.kind === 'text' &&
    (session.maxLength !== incoming.maxLength ||
      session.placeholder !== incoming.placeholder)
  ) {
    next = {
      ...session,
      maxLength: incoming.maxLength,
      placeholder: incoming.placeholder,
    }
  }
  const nextError = composing
    ? session.error
    : validate(next, column.edit, snapshot.dates)
  const effects: EditEffect[] = moved
    ? [
        {
          kind: 'move-active',
          rowIndex: resolved.rowIndex,
          columnIndex: nextColumnIndex,
        },
      ]
    : []

  if (
    !moved &&
    session.header === column.header &&
    session === next &&
    session.error === nextError &&
    session.underlyingChanged === nextUnderlyingChanged
  ) {
    return { state: session, effects }
  }

  return {
    state: {
      ...next,
      rowIndex: resolved.rowIndex,
      columnIndex: nextColumnIndex,
      header: column.header,
      error: nextError,
      underlyingChanged: nextUnderlyingChanged,
    },
    effects,
  }
}
