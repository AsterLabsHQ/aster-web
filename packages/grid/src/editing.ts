import type {
  DisplayRow,
  GridCellCommit,
  GridCellStatus,
  GridColumn,
  GridTextEdit,
} from './types'

export type IdleEditSession = {
  readonly status: 'idle'
}

export type ActiveTextEditSession = {
  readonly status: 'editing'
  readonly kind: 'text'
  readonly rowIndex: number
  readonly columnIndex: number
  readonly rowId: string
  readonly columnId: string
  readonly header: string
  readonly entry: 'replace-all' | 'typed'
  readonly previous: string
  readonly draft: string
  readonly composing: boolean
  readonly maxLength?: number | undefined
  readonly placeholder?: string | undefined
  readonly error: string | undefined
  readonly underlyingChanged: boolean
  readonly focused: boolean
}

export type EditSession = IdleEditSession | ActiveTextEditSession

export const idleEditSession: IdleEditSession = { status: 'idle' }

export type EditKeyInput = {
  readonly key: string
  readonly ctrlKey?: boolean | undefined
  readonly metaKey?: boolean | undefined
  readonly altKey?: boolean | undefined
  readonly shiftKey?: boolean | undefined
  readonly isComposing?: boolean | undefined
  readonly keyCode?: number | undefined
}

export type GridEditSnapshot<Row> = {
  readonly enabled: boolean
  readonly rowCount: number
  readonly columnCount: number
  readonly columns: readonly GridColumn<Row>[]
  readonly getRow: (index: number) => DisplayRow<Row> | undefined
  readonly loadedRowIndices: Iterable<number>
  readonly canEdit: ((row: Row, columnId: string) => boolean) | undefined
  readonly cellStatus:
    ((rowId: string, columnId: string) => GridCellStatus) | undefined
}

export type EditEvent =
  | {
      readonly type: 'enter-key'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly type: 'f2-key'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly type: 'click-active-cell'
      readonly rowIndex: number
      readonly columnIndex: number
      readonly wasActive: boolean
      readonly isLinkText?: boolean | undefined
    }
  | {
      readonly type: 'click-affordance'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly type: 'printable-key'
      readonly rowIndex: number
      readonly columnIndex: number
      readonly input: EditKeyInput
    }
  | {
      readonly type: 'change'
      readonly value: string
      readonly composing?: boolean
    }
  | {
      readonly type: 'enter'
      readonly input: EditKeyInput
      readonly composing: boolean
    }
  | {
      readonly type: 'escape'
      readonly input?: EditKeyInput | undefined
      readonly composing?: boolean | undefined
    }
  | {
      readonly type: 'tab'
      readonly shiftKey: boolean
    }
  | {
      readonly type: 'pointer-down-cell'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly type: 'pointer-down-outside'
    }
  | {
      readonly type: 'reenter-grid'
    }
  | {
      readonly type: 'focus-editor'
    }
  | {
      readonly type: 'result-change'
    }
  | {
      readonly type: 'sync'
    }

type EditEffect =
  | {
      readonly kind: 'reveal'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly kind: 'focus-editor'
      readonly selectAll: boolean
    }
  | {
      readonly kind: 'focus-table'
    }
  | {
      readonly kind: 'move-active'
      readonly rowIndex: number
      readonly columnIndex: number
    }
  | {
      readonly kind: 'commit'
      readonly commit: GridCellCommit
    }
  | {
      readonly kind: 'announce-discarded'
      readonly header: string
    }

export type EditTransition = {
  readonly state: EditSession
  readonly effects: readonly EditEffect[]
}

export function assertValidMaxLength(maxLength: number | undefined): void {
  if (
    maxLength !== undefined &&
    (!Number.isInteger(maxLength) || maxLength < 1)
  )
    throw new RangeError('GRID_EDIT_MAX_LENGTH')
}

export function isImeKeyEvent(input: EditKeyInput, composing = false): boolean {
  return (
    composing ||
    input.isComposing === true ||
    input.key === 'Process' ||
    input.key === 'Dead' ||
    input.keyCode === 229
  )
}

export function isPrintableEditKey(
  input: EditKeyInput,
  composing = false,
): boolean {
  if (isImeKeyEvent(input, composing)) return false
  if (input.ctrlKey === true || input.metaKey === true || input.altKey === true)
    return false
  return input.key.length === 1 && input.key !== ' '
}

export function isEnterCommitAllowed(
  input: EditKeyInput,
  composing: boolean,
): boolean {
  return (
    input.key === 'Enter' &&
    !composing &&
    input.isComposing !== true &&
    input.keyCode !== 229
  )
}

function isEscapeCancelledByIme(
  input: EditKeyInput | undefined,
  composing: boolean | undefined,
): boolean {
  return (
    composing === true || input?.isComposing === true || input?.keyCode === 229
  )
}

type EditableCell<Row> = {
  readonly rowId: string
  readonly row: Row
  readonly column: GridColumn<Row>
  readonly edit: GridTextEdit<Row>
}

function resolveEditableCell<Row>(
  snapshot: GridEditSnapshot<Row>,
  rowIndex: number,
  columnIndex: number,
): EditableCell<Row> | undefined {
  if (!snapshot.enabled) return undefined
  if (rowIndex < 0 || rowIndex >= snapshot.rowCount) return undefined
  if (columnIndex < 1 || columnIndex > snapshot.columns.length) return undefined
  const column = snapshot.columns.at(columnIndex - 1)
  if (column?.edit === undefined) return undefined
  const display = snapshot.getRow(rowIndex)
  if (display?.kind !== 'item') return undefined
  if (snapshot.canEdit?.(display.row, column.id) !== true) return undefined
  return { rowId: display.id, row: display.row, column, edit: column.edit }
}

export function isCellEditable<Row>(
  snapshot: GridEditSnapshot<Row>,
  rowIndex: number,
  columnIndex: number,
): boolean {
  return resolveEditableCell(snapshot, rowIndex, columnIndex) !== undefined
}

export function isCommitPending(status: GridCellStatus) {
  return status === 'pending'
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

function limitText(value: string, maxLength: number | undefined): string {
  if (maxLength === undefined || value.length <= maxLength) return value
  const boundary = value.codePointAt(maxLength - 1)
  return value.slice(
    0,
    boundary !== undefined && boundary > 0xffff ? maxLength - 1 : maxLength,
  )
}

function startTextSession<Row>(
  snapshot: GridEditSnapshot<Row>,
  rowIndex: number,
  columnIndex: number,
  entry: 'replace-all' | 'typed',
  typedKey?: string,
  moveActive = false,
): EditTransition {
  const cell = resolveEditableCell(snapshot, rowIndex, columnIndex)
  if (cell === undefined) return { state: idleEditSession, effects: [] }
  if (isCommitPending(snapshot.cellStatus?.(cell.rowId, cell.column.id)))
    return { state: idleEditSession, effects: [] }
  assertValidMaxLength(cell.edit.maxLength)
  const previous = cell.edit.value(cell.row)
  const draft =
    entry === 'typed' && typedKey !== undefined
      ? limitText(typedKey, cell.edit.maxLength)
      : previous
  const error = cell.edit.validate?.(draft)
  const effects: EditEffect[] = []
  if (moveActive) effects.push({ kind: 'move-active', rowIndex, columnIndex })
  effects.push(
    { kind: 'reveal', rowIndex, columnIndex },
    { kind: 'focus-editor', selectAll: entry === 'replace-all' },
  )
  return {
    state: {
      status: 'editing',
      kind: 'text',
      rowIndex,
      columnIndex,
      rowId: cell.rowId,
      columnId: cell.column.id,
      header: cell.column.header,
      entry,
      previous,
      draft,
      composing: false,
      maxLength: cell.edit.maxLength,
      placeholder: cell.edit.placeholder,
      error,
      underlyingChanged: false,
      focused: true,
    },
    effects,
  }
}

function validateSessionDraft<Row>(
  session: ActiveTextEditSession,
  snapshot: GridEditSnapshot<Row>,
  draft: string,
): string | undefined {
  const column = snapshot.columns.find((c) => c.id === session.columnId)
  if (column?.edit !== undefined) return column.edit.validate?.(draft)
  return session.error
}

function commitEffect(session: ActiveTextEditSession): EditEffect | undefined {
  if (Object.is(session.draft, session.previous)) return undefined
  return {
    kind: 'commit',
    commit: {
      kind: 'text',
      rowId: session.rowId,
      columnId: session.columnId,
      value: session.draft,
      previous: session.previous,
    },
  }
}

function clampActiveRow(rowIndex: number, rowCount: number): number {
  return rowCount <= 0 ? -1 : Math.min(rowIndex, rowCount - 1)
}

function clampActiveColumn(columnIndex: number, columnCount: number): number {
  return Math.max(0, Math.min(columnIndex, columnCount - 1))
}

function discardSession(
  session: ActiveTextEditSession,
  header: string,
  moveTo?: { readonly rowIndex: number; readonly columnIndex: number },
): EditTransition {
  const effects: EditEffect[] = []
  if (!Object.is(session.draft, session.previous))
    effects.push({ kind: 'announce-discarded', header })
  if (moveTo !== undefined)
    effects.push({
      kind: 'move-active',
      rowIndex: moveTo.rowIndex,
      columnIndex: moveTo.columnIndex,
    })
  if (session.focused) effects.push({ kind: 'focus-table' })
  return { state: idleEditSession, effects }
}

function resolveRowById<Row>(
  snapshot: GridEditSnapshot<Row>,
  rowId: string,
  hintIndex: number,
): { readonly rowIndex: number; readonly row: Row } | undefined {
  if (hintIndex >= 0 && hintIndex < snapshot.rowCount) {
    const direct = snapshot.getRow(hintIndex)
    if (direct?.kind === 'item' && direct.id === rowId)
      return { rowIndex: hintIndex, row: direct.row }
  }
  for (const index of snapshot.loadedRowIndices) {
    if (index === hintIndex || index < 0 || index >= snapshot.rowCount) continue
    const candidate = snapshot.getRow(index)
    if (candidate?.kind === 'item' && candidate.id === rowId)
      return { rowIndex: index, row: candidate.row }
  }
  return undefined
}

function syncActiveSession<Row>(
  session: ActiveTextEditSession,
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
  const resolved = resolveRowById(snapshot, session.rowId, session.rowIndex)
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

  if (snapshot.canEdit?.(resolved.row, column.id) !== true) {
    return discardSession(
      session,
      column.header,
      moved
        ? { rowIndex: resolved.rowIndex, columnIndex: nextColumnIndex }
        : undefined,
    )
  }

  assertValidMaxLength(column.edit.maxLength)
  const nextUnderlying = column.edit.value(resolved.row)
  const dirty = session.composing || !Object.is(session.draft, session.previous)
  const underlyingDiffers = !Object.is(nextUnderlying, session.previous)

  const nextPrevious =
    underlyingDiffers && !dirty ? nextUnderlying : session.previous
  const nextDraft = underlyingDiffers && !dirty ? nextUnderlying : session.draft
  const nextUnderlyingChanged = underlyingDiffers && dirty
  const nextError = session.composing
    ? session.error
    : column.edit.validate?.(nextDraft)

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
    Object.is(session.previous, nextPrevious) &&
    Object.is(session.draft, nextDraft) &&
    session.maxLength === column.edit.maxLength &&
    session.placeholder === column.edit.placeholder &&
    session.error === nextError &&
    session.underlyingChanged === nextUnderlyingChanged
  ) {
    return { state: session, effects }
  }

  return {
    state: {
      ...session,
      rowIndex: resolved.rowIndex,
      columnIndex: nextColumnIndex,
      header: column.header,
      previous: nextPrevious,
      draft: nextDraft,
      maxLength: column.edit.maxLength,
      placeholder: column.edit.placeholder,
      error: nextError,
      underlyingChanged: nextUnderlyingChanged,
    },
    effects,
  }
}

export function reduceEditSession<Row>(
  session: EditSession,
  event: EditEvent,
  snapshot: GridEditSnapshot<Row>,
): EditTransition {
  if (session.status === 'idle') {
    switch (event.type) {
      case 'enter-key': {
        if (event.columnIndex < 1) return { state: session, effects: [] }
        const column = snapshot.columns.at(event.columnIndex - 1)
        if (column?.rowHeader === true) return { state: session, effects: [] }
        return startTextSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'replace-all',
        )
      }
      case 'f2-key': {
        if (event.rowIndex < 0 || event.columnIndex < 1)
          return { state: session, effects: [] }
        return startTextSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'replace-all',
        )
      }
      case 'click-active-cell': {
        if (!event.wasActive || event.isLinkText === true)
          return { state: session, effects: [] }
        return startTextSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'replace-all',
        )
      }
      case 'click-affordance': {
        return startTextSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'replace-all',
          undefined,
          true,
        )
      }
      case 'printable-key': {
        if (!isPrintableEditKey(event.input))
          return { state: session, effects: [] }
        return startTextSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'typed',
          event.input.key,
        )
      }
      case 'change':
      case 'enter':
      case 'escape':
      case 'tab':
      case 'pointer-down-cell':
      case 'pointer-down-outside':
      case 'reenter-grid':
      case 'focus-editor':
      case 'result-change':
      case 'sync':
        return { state: session, effects: [] }
    }
  }

  if (session.composing) {
    if (
      event.type === 'enter' ||
      event.type === 'escape' ||
      event.type === 'tab'
    )
      return { state: session, effects: [] }
    // A pointer exit can precede the browser's compositionend on blur.
    if (
      event.type === 'pointer-down-outside' ||
      ((event.type === 'pointer-down-cell' ||
        event.type === 'click-affordance') &&
        (event.rowIndex !== session.rowIndex ||
          event.columnIndex !== session.columnIndex))
    ) {
      session = {
        ...session,
        composing: false,
        draft: limitText(session.draft, session.maxLength),
      }
    }
  }
  switch (event.type) {
    case 'change': {
      const composing = event.composing === true
      const draft = composing
        ? event.value
        : limitText(event.value, session.maxLength)
      const error = composing
        ? session.error
        : validateSessionDraft(session, snapshot, draft)
      if (
        composing === session.composing &&
        Object.is(draft, session.draft) &&
        error === session.error
      )
        return { state: session, effects: [] }
      return {
        state: { ...session, composing, draft, error },
        effects: [],
      }
    }
    case 'enter': {
      if (!isEnterCommitAllowed(event.input, event.composing))
        return { state: session, effects: [] }
      const error = validateSessionDraft(session, snapshot, session.draft)
      if (error !== undefined) {
        return {
          state: { ...session, error, focused: true },
          effects: [{ kind: 'focus-editor', selectAll: false }],
        }
      }
      const commit = commitEffect(session)
      const effects: EditEffect[] = []
      if (commit !== undefined) effects.push(commit)
      effects.push({ kind: 'focus-table' })
      return { state: idleEditSession, effects }
    }
    case 'escape': {
      if (isEscapeCancelledByIme(event.input, event.composing))
        return { state: session, effects: [] }
      return {
        state: idleEditSession,
        effects: [{ kind: 'focus-table' }],
      }
    }
    case 'tab': {
      const error = validateSessionDraft(session, snapshot, session.draft)
      if (error !== undefined) {
        return {
          state: { ...session, error, focused: true },
          effects: [{ kind: 'focus-editor', selectAll: false }],
        }
      }
      const nextColumn = event.shiftKey
        ? Math.max(0, session.columnIndex - 1)
        : Math.min(snapshot.columnCount - 1, session.columnIndex + 1)
      const commit = commitEffect(session)
      const effects: EditEffect[] = []
      if (commit !== undefined) effects.push(commit)
      effects.push(
        {
          kind: 'move-active',
          rowIndex: session.rowIndex,
          columnIndex: nextColumn,
        },
        {
          kind: 'reveal',
          rowIndex: session.rowIndex,
          columnIndex: nextColumn,
        },
        { kind: 'focus-table' },
      )
      return { state: idleEditSession, effects }
    }
    case 'pointer-down-cell': {
      if (
        event.rowIndex === session.rowIndex &&
        event.columnIndex === session.columnIndex
      ) {
        return { state: session, effects: [] }
      }
      const error = validateSessionDraft(session, snapshot, session.draft)
      if (error !== undefined) {
        return {
          state: { ...session, error, focused: true },
          effects: [
            {
              kind: 'reveal',
              rowIndex: session.rowIndex,
              columnIndex: session.columnIndex,
            },
            { kind: 'focus-editor', selectAll: false },
          ],
        }
      }
      const commit = commitEffect(session)
      const effects: EditEffect[] = []
      if (commit !== undefined) effects.push(commit)
      effects.push(
        {
          kind: 'move-active',
          rowIndex: event.rowIndex,
          columnIndex: event.columnIndex,
        },
        { kind: 'focus-table' },
      )
      return { state: idleEditSession, effects }
    }
    case 'click-affordance': {
      if (
        event.rowIndex === session.rowIndex &&
        event.columnIndex === session.columnIndex
      ) {
        return {
          state: { ...session, focused: true },
          effects: [
            {
              kind: 'reveal',
              rowIndex: session.rowIndex,
              columnIndex: session.columnIndex,
            },
            { kind: 'focus-editor', selectAll: false },
          ],
        }
      }
      const error = validateSessionDraft(session, snapshot, session.draft)
      if (error !== undefined) {
        return {
          state: { ...session, error, focused: true },
          effects: [
            {
              kind: 'reveal',
              rowIndex: session.rowIndex,
              columnIndex: session.columnIndex,
            },
            { kind: 'focus-editor', selectAll: false },
          ],
        }
      }
      const commit = commitEffect(session)
      const next = startTextSession(
        snapshot,
        event.rowIndex,
        event.columnIndex,
        'replace-all',
        undefined,
        true,
      )
      const effects: EditEffect[] = []
      if (commit !== undefined) effects.push(commit)
      if (next.state.status === 'editing') {
        effects.push(...next.effects)
        return { state: next.state, effects }
      }
      effects.push(
        {
          kind: 'move-active',
          rowIndex: event.rowIndex,
          columnIndex: event.columnIndex,
        },
        { kind: 'focus-table' },
      )
      return { state: idleEditSession, effects }
    }
    case 'pointer-down-outside': {
      const error = validateSessionDraft(session, snapshot, session.draft)
      if (error !== undefined) {
        return {
          state: { ...session, error, focused: false },
          effects: [],
        }
      }
      const commit = commitEffect(session)
      return {
        state: idleEditSession,
        effects: commit !== undefined ? [commit] : [],
      }
    }
    case 'reenter-grid': {
      return {
        state: { ...session, focused: true },
        effects: [
          {
            kind: 'reveal',
            rowIndex: session.rowIndex,
            columnIndex: session.columnIndex,
          },
          { kind: 'focus-editor', selectAll: false },
        ],
      }
    }
    case 'focus-editor': {
      return {
        state: session.focused ? session : { ...session, focused: true },
        effects: [
          {
            kind: 'reveal',
            rowIndex: session.rowIndex,
            columnIndex: session.columnIndex,
          },
        ],
      }
    }
    case 'result-change': {
      return discardSession(session, session.header)
    }
    case 'sync': {
      return syncActiveSession(session, snapshot)
    }
    case 'enter-key':
    case 'f2-key':
    case 'click-active-cell':
    case 'printable-key':
      return { state: session, effects: [] }
  }
}

export type TrackedCellError<Row> = {
  readonly row: Row
  readonly rowId: string
  readonly columnId: string
  readonly header: string
  readonly error: string
}

export function cellKey(rowId: string, columnId: string): string {
  return rowId + '\0' + columnId
}

export function diffCommitErrors<Row>(
  previous: ReadonlyMap<string, string>,
  candidates: readonly {
    readonly row: Row
    readonly rowId: string
    readonly columnId: string
    readonly header: string
    readonly status: GridCellStatus
  }[],
): {
  readonly next: Map<string, string>
  readonly fresh: readonly TrackedCellError<Row>[]
} {
  const next = new Map<string, string>()
  const fresh: TrackedCellError<Row>[] = []
  for (const item of candidates) {
    if (typeof item.status !== 'object') continue
    const key = cellKey(item.rowId, item.columnId)
    if (next.has(key)) continue
    next.set(key, item.status.error)
    if (previous.get(key) !== item.status.error) {
      fresh.push({
        row: item.row,
        rowId: item.rowId,
        columnId: item.columnId,
        header: item.header,
        error: item.status.error,
      })
    }
  }
  return { next, fresh }
}
