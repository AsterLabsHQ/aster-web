import {
  compareDates,
  formatCalendarDate,
  parseDateRange,
  type CalendarDate,
} from '@aster/ui'
import type {
  DisplayRow,
  GridCellCommit,
  GridCellStatus,
  GridColumn,
  GridColumnEdit,
  GridDatesConfig,
  GridDateRangeEdit,
  GridPerson,
  GridProps,
} from './types'

export type IdleEditSession = {
  readonly status: 'idle'
}

type SessionBase = {
  readonly status: 'editing'
  readonly rowIndex: number
  readonly columnIndex: number
  readonly rowId: string
  readonly columnId: string
  readonly header: string
  readonly entry: 'replace-all' | 'typed'
  readonly error: string | undefined
  readonly underlyingChanged: boolean
  readonly focused: boolean
}

type ValueFields<K extends GridCellCommit['kind']> = {
  readonly kind: K
  readonly previous: Extract<GridCellCommit, { kind: K }>['previous']
  readonly draft: Extract<GridCellCommit, { kind: K }>['value']
}

type TextFields = ValueFields<'text'> & {
  readonly composing: boolean
  readonly maxLength?: number | undefined
  readonly placeholder?: string | undefined
}
type DateFields = ValueFields<'dateRange'> & {
  readonly startText: string
  readonly endText: string
}
type PickerFields = { readonly query: string } & (
  | ValueFields<'options-single'>
  | ValueFields<'options-multiple'>
  | ValueFields<'person-single'>
  | ValueFields<'person-multiple'>
)
export type ActiveTextEditSession = SessionBase & TextFields
export type PickerEditSession = SessionBase & PickerFields
export type DateEditSession = SessionBase & DateFields
type ActiveSession = ActiveTextEditSession | PickerEditSession | DateEditSession
export type EditSession = IdleEditSession | ActiveSession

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
  readonly dates?: GridDatesConfig | undefined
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
      readonly type: 'date-input'
      readonly startText: string
      readonly endText: string
      readonly commit: boolean
    }
  | { readonly type: 'query'; readonly query: string }
  | { readonly type: 'clear' }
  | { readonly type: 'pick-option'; readonly id: string }
  | { readonly type: 'pick-person'; readonly person: GridPerson }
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

export function assertEditLabels<Row>(
  props: Pick<
    GridProps<Row>,
    'columns' | 'editLabels' | 'onCellCommit' | 'dates'
  >,
): void {
  if (props.onCellCommit === undefined) return
  for (const { edit } of props.columns) {
    if (edit?.kind === 'dateRange' && props.dates === undefined)
      throw new Error('GRID_DATES_CONFIG')
    if (
      (edit?.kind === 'options' && props.editLabels?.options === undefined) ||
      (edit?.kind === 'person' && props.editLabels?.person === undefined)
    )
      throw new Error('GRID_EDIT_LABELS')
  }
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
  readonly edit: GridColumnEdit<Row>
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

function readValue<Row>(
  edit: GridColumnEdit<Row>,
  row: Row,
  typedKey?: string,
): TextFields | PickerFields | DateFields {
  const query = typedKey ?? ''
  switch (edit.kind) {
    case 'dateRange': {
      const previous = edit.value(row)
      return {
        kind: 'dateRange',
        previous,
        draft: previous,
        startText: previous.start ? formatCalendarDate(previous.start) : '',
        endText: previous.end ? formatCalendarDate(previous.end) : '',
      }
    }
    case 'text': {
      assertValidMaxLength(edit.maxLength)
      const previous = edit.value(row)
      return {
        kind: 'text',
        previous,
        draft:
          typedKey === undefined
            ? previous
            : limitText(typedKey, edit.maxLength),
        maxLength: edit.maxLength,
        placeholder: edit.placeholder,
        composing: false,
      }
    }
    case 'options': {
      if (edit.multiple === true) {
        const previous = edit.value(row)
        return { kind: 'options-multiple', previous, draft: previous, query }
      }
      const previous = edit.value(row)
      return { kind: 'options-single', previous, draft: previous, query }
    }
    case 'person': {
      if (edit.multiple === true) {
        const previous = edit.value(row)
        return { kind: 'person-multiple', previous, draft: previous, query }
      }
      const previous = edit.value(row)
      return { kind: 'person-single', previous, draft: previous, query }
    }
  }
}

function dateDraft<Row>(
  text: Pick<DateFields, 'startText' | 'endText'>,
  edit: GridDateRangeEdit<Row>,
  dates: GridDatesConfig | undefined,
) {
  if (!dates) throw new Error('GRID_DATES_CONFIG')
  const { start, end, error } = parseDateRange(
    text.startText,
    text.endText,
    dates.labels,
  )
  const draft = { start, end }
  return { draft, error: error ?? edit.validate?.(draft) }
}

function validate<Row>(
  value: TextFields | PickerFields | DateFields,
  edit: GridColumnEdit<Row>,
  dates?: GridDatesConfig,
): string | undefined {
  switch (edit.kind) {
    case 'dateRange': {
      if (value.kind !== 'dateRange') break
      return dateDraft(value, edit, dates).error
    }
    case 'text':
      if (value.kind === 'text') return edit.validate?.(value.draft)
      break
    case 'options':
      if (edit.multiple === true) {
        if (value.kind === 'options-multiple')
          return edit.validate?.(value.draft)
      } else if (value.kind === 'options-single')
        return edit.validate?.(value.draft)
      break
    case 'person':
      if (edit.multiple === true) {
        if (value.kind === 'person-multiple')
          return edit.validate?.(value.draft)
      } else if (value.kind === 'person-single')
        return edit.validate?.(value.draft)
      break
  }
  throw new Error('GRID_EDIT_KIND')
}

function keyOf(item: string | GridPerson | undefined) {
  return typeof item === 'string' ? item : item?.memberId
}
function sameDay(a: CalendarDate | undefined, b: CalendarDate | undefined) {
  return a && b ? compareDates(a, b) === 0 : a === b
}

function isDirty(session: ActiveSession) {
  if (
    session.kind === 'dateRange' &&
    ((session.startText !== '' && session.draft.start === undefined) ||
      (session.endText !== '' && session.draft.end === undefined))
  )
    return true
  return !sameValue(session.draft, session.previous)
}

function sameValue(
  a: GridCellCommit['value'],
  b: GridCellCommit['value'],
): boolean {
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

function startSession<Row>(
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
  if (entry === 'typed' && cell.edit.kind === 'dateRange')
    return { state: idleEditSession, effects: [] }
  const fields = readValue(cell.edit, cell.row, typedKey)
  const error = validate(fields, cell.edit, snapshot.dates)
  const effects: EditEffect[] = []
  if (moveActive) effects.push({ kind: 'move-active', rowIndex, columnIndex })
  effects.push(
    { kind: 'reveal', rowIndex, columnIndex },
    {
      kind: 'focus-editor',
      selectAll:
        fields.kind === 'dateRange' ||
        (fields.kind === 'text' && entry === 'replace-all'),
    },
  )
  return {
    state: {
      status: 'editing',
      ...fields,
      rowIndex,
      columnIndex,
      rowId: cell.rowId,
      columnId: cell.column.id,
      header: cell.column.header,
      entry,
      error,
      underlyingChanged: false,
      focused: true,
    },
    effects,
  }
}

function validateSessionDraft<Row>(
  session: ActiveSession,
  snapshot: GridEditSnapshot<Row>,
): string | undefined {
  const column = snapshot.columns.find((c) => c.id === session.columnId)
  if (column?.edit !== undefined)
    return validate(session, column.edit, snapshot.dates)
  return session.error
}

function commitValue<K extends string, V>(
  session: SessionBase & { kind: K; draft: V; previous: V },
) {
  return {
    kind: session.kind,
    rowId: session.rowId,
    columnId: session.columnId,
    value: session.draft,
    previous: session.previous,
  }
}
function commitEffect(session: ActiveSession): EditEffect | undefined {
  if (sameValue(session.draft, session.previous)) return undefined
  switch (session.kind) {
    case 'dateRange':
      return { kind: 'commit', commit: commitValue(session) }
    case 'text':
      return { kind: 'commit', commit: commitValue(session) }
    case 'options-single':
      return { kind: 'commit', commit: commitValue(session) }
    case 'options-multiple':
      return { kind: 'commit', commit: commitValue(session) }
    case 'person-single':
      return { kind: 'commit', commit: commitValue(session) }
    case 'person-multiple':
      return { kind: 'commit', commit: commitValue(session) }
  }
}

function finish(session: ActiveSession): EditTransition {
  const commit = commitEffect(session)
  const effects: EditEffect[] = []
  if (commit !== undefined) effects.push(commit)
  effects.push({ kind: 'focus-table' })
  return { state: idleEditSession, effects }
}

function clampActiveRow(rowIndex: number, rowCount: number): number {
  return rowCount <= 0 ? -1 : Math.min(rowIndex, rowCount - 1)
}

function clampActiveColumn(columnIndex: number, columnCount: number): number {
  return Math.max(0, Math.min(columnIndex, columnCount - 1))
}

function discardSession(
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

function toggle<T extends string | GridPerson>(
  items: readonly T[],
  item: T,
): readonly T[] {
  const rest = items.filter((candidate) => keyOf(candidate) !== keyOf(item))
  return rest.length === items.length ? [...items, item] : rest
}

function applyPick<Row>(
  session: PickerEditSession,
  edit: GridColumnEdit<Row>,
): EditTransition {
  const error = validate(session, edit)
  if (
    error === undefined &&
    (session.kind === 'options-single' || session.kind === 'person-single')
  )
    return finish(session)
  return { state: { ...session, error }, effects: [] }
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
        return startSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'replace-all',
        )
      }
      case 'f2-key': {
        if (event.rowIndex < 0 || event.columnIndex < 1)
          return { state: session, effects: [] }
        return startSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'replace-all',
        )
      }
      case 'click-active-cell': {
        if (!event.wasActive || event.isLinkText === true)
          return { state: session, effects: [] }
        return startSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'replace-all',
        )
      }
      case 'click-affordance': {
        return startSession(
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
        return startSession(
          snapshot,
          event.rowIndex,
          event.columnIndex,
          'typed',
          event.input.key,
        )
      }
      case 'date-input':
      case 'query':
      case 'pick-option':
      case 'pick-person':
      case 'clear':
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

  if (session.kind === 'text' && session.composing) {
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
    case 'date-input': {
      if (session.kind !== 'dateRange') return { state: session, effects: [] }
      const edit = snapshot.columns.at(session.columnIndex - 1)?.edit
      if (edit?.kind !== 'dateRange') return { state: session, effects: [] }
      const { startText, endText } = event
      const next = {
        ...session,
        startText,
        endText,
        ...dateDraft(event, edit, snapshot.dates),
      }
      if (event.commit && next.error === undefined) return finish(next)
      return { state: next, effects: [] }
    }
    case 'query':
      return {
        state:
          !('query' in session) || session.query === event.query
            ? session
            : { ...session, query: event.query },
        effects: [],
      }
    case 'pick-option': {
      const edit = snapshot.columns.at(session.columnIndex - 1)?.edit
      if (edit?.kind !== 'options') return { state: session, effects: [] }
      const enabled = edit.choices.some(
        (choice) => choice.id === event.id && choice.disabled !== true,
      )
      if (session.kind === 'options-single' && enabled)
        return applyPick({ ...session, draft: event.id }, edit)
      // A disabled choice cannot be added, but one picked earlier can still be removed.
      if (
        session.kind === 'options-multiple' &&
        (enabled || session.draft.includes(event.id))
      )
        return applyPick(
          { ...session, draft: toggle(session.draft, event.id) },
          edit,
        )
      return { state: session, effects: [] }
    }
    case 'pick-person': {
      const edit = snapshot.columns.at(session.columnIndex - 1)?.edit
      if (edit?.kind === 'person') {
        if (session.kind === 'person-single')
          return applyPick({ ...session, draft: event.person }, edit)
        if (session.kind === 'person-multiple')
          return applyPick(
            { ...session, draft: toggle(session.draft, event.person) },
            edit,
          )
      }
      return { state: session, effects: [] }
    }
    case 'clear': {
      const edit = snapshot.columns.at(session.columnIndex - 1)?.edit
      if (session.kind === 'dateRange') {
        if (edit?.kind !== 'dateRange' || edit.allowClear === false)
          return { state: session, effects: [] }
        return reduceEditSession(
          session,
          { type: 'date-input', startText: '', endText: '', commit: false },
          snapshot,
        )
      }
      if (
        edit === undefined ||
        edit.kind === 'text' ||
        edit.allowClear !== true
      )
        return { state: session, effects: [] }
      switch (session.kind) {
        case 'text':
          return { state: session, effects: [] }
        case 'options-single':
        case 'person-single':
          return applyPick({ ...session, draft: null }, edit)
        case 'options-multiple':
        case 'person-multiple':
          return applyPick({ ...session, draft: [] }, edit)
      }
    }
    case 'change': {
      if (session.kind !== 'text') return { state: session, effects: [] }
      const composing = event.composing === true
      const draft = composing
        ? event.value
        : limitText(event.value, session.maxLength)
      const error = composing
        ? session.error
        : validateSessionDraft({ ...session, draft }, snapshot)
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
      const error = validateSessionDraft(session, snapshot)
      if (error !== undefined) {
        return {
          state: { ...session, error, focused: true },
          effects: [{ kind: 'focus-editor', selectAll: false }],
        }
      }
      return finish(session)
    }
    case 'escape': {
      if (isEscapeCancelledByIme(event.input, event.composing))
        return { state: session, effects: [] }

      if (
        session.kind === 'options-multiple' ||
        session.kind === 'person-multiple'
      ) {
        return validateSessionDraft(session, snapshot) === undefined
          ? finish(session)
          : discardSession({ ...session, focused: true }, session.header)
      }
      return {
        state: idleEditSession,
        effects: [{ kind: 'focus-table' }],
      }
    }
    case 'tab': {
      const error = validateSessionDraft(session, snapshot)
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
      const error = validateSessionDraft(session, snapshot)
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
      const error = validateSessionDraft(session, snapshot)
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
      const next = startSession(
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
      const error = validateSessionDraft(session, snapshot)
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
