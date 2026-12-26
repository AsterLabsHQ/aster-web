import { isCommitPending, canClear, enabledChoice, write } from './write'
import {
  type GridEditSnapshot,
  type EditStartEvent,
  type EditTransition,
  idleEditSession,
  type EditEffect,
  type ActiveSession,
  type PickerEditSession,
  type EditSession,
  type EditEvent,
} from './edit-session'
import { resolveEditableCell } from './edit-access'
import {
  readValue,
  validate,
  validateSessionDraft,
  limitText,
  dateDraft,
  toggle,
} from './edit-draft'
import {
  isPrintableEditKey,
  isEnterCommitAllowed,
  isEscapeCancelledByIme,
} from './edit-keys'
import { discardSession, syncActiveSession } from './edit-sync'

function startSession<Row>(
  snapshot: GridEditSnapshot<Row>,
  event: EditStartEvent,
): EditTransition {
  const { rowIndex, columnIndex } = event
  const origin =
    event.type === 'click-active-cell' || event.type === 'click-affordance'
      ? 'pointer'
      : 'keyboard'
  const typedKey = event.type === 'printable-key' ? event.input.key : undefined
  const entry = typedKey === undefined ? 'replace-all' : 'typed'
  const cell = resolveEditableCell(snapshot, rowIndex, columnIndex)
  if (cell === undefined) return { state: idleEditSession, effects: [] }
  if (isCommitPending(snapshot.cellStatus?.(cell.rowId, cell.column.id)))
    return { state: idleEditSession, effects: [] }
  if (entry === 'typed' && cell.edit.kind === 'dateRange')
    return { state: idleEditSession, effects: [] }
  const fields = readValue(cell.edit, cell.row, typedKey)
  const error = validate(fields, cell.edit, snapshot.dates)
  const effects: EditEffect[] = []
  if (event.type === 'click-affordance')
    effects.push({ kind: 'move-active', rowIndex, columnIndex })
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
      groupId: cell.groupId,
      columnId: cell.column.id,
      header: cell.column.header,
      origin,
      entry,
      error,
      underlyingChanged: false,
      focused: true,
    },
    effects,
  }
}

function commitEffect<Row>(
  session: ActiveSession,
  snapshot: GridEditSnapshot<Row>,
): EditEffect | undefined {
  const { rowIndex, columnIndex, draft: value } = session
  const { cells, skipped } = write(snapshot, [
    { rowIndex, columnIndex, value, session },
  ])
  const commit = cells[0]
  if (commit) return { kind: 'commit', commit }
  if (skipped[0]) return { kind: 'skip', skipped: skipped[0] }
  return undefined
}

function finish<Row>(
  session: ActiveSession,
  snapshot: GridEditSnapshot<Row>,
): EditTransition {
  const commit = commitEffect(session, snapshot)
  const effects: EditEffect[] = []
  if (commit !== undefined) effects.push(commit)
  effects.push({ kind: 'focus-table', origin: session.origin })
  return { state: idleEditSession, effects }
}

function applyPick<Row>(
  session: PickerEditSession,
  snapshot: GridEditSnapshot<Row>,
): EditTransition {
  const error = validateSessionDraft(session, snapshot)
  if (
    error === undefined &&
    (session.kind === 'options-single' || session.kind === 'person-single')
  )
    return finish(session, snapshot)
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
        return startSession(snapshot, event)
      }
      case 'f2-key': {
        if (event.rowIndex < 0 || event.columnIndex < 1)
          return { state: session, effects: [] }
        return startSession(snapshot, event)
      }
      case 'click-active-cell': {
        if (!event.wasActive || event.isLinkText === true)
          return { state: session, effects: [] }
        return startSession(snapshot, event)
      }
      case 'click-affordance': {
        return startSession(snapshot, event)
      }
      case 'printable-key': {
        if (!isPrintableEditKey(event.input))
          return { state: session, effects: [] }
        return startSession(snapshot, event)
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
      if (event.commit && next.error === undefined)
        return finish(next, snapshot)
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
      const enabled = enabledChoice(edit, event.id)
      if (session.kind === 'options-single' && enabled)
        return applyPick({ ...session, draft: event.id }, snapshot)
      // A disabled choice cannot be added, but one picked earlier can still be removed.
      if (
        session.kind === 'options-multiple' &&
        (enabled || session.draft.includes(event.id))
      )
        return applyPick(
          { ...session, draft: toggle(session.draft, event.id) },
          snapshot,
        )
      return { state: session, effects: [] }
    }
    case 'pick-person': {
      const edit = snapshot.columns.at(session.columnIndex - 1)?.edit
      if (edit?.kind === 'person') {
        if (session.kind === 'person-single')
          return applyPick({ ...session, draft: event.person }, snapshot)
        if (session.kind === 'person-multiple')
          return applyPick(
            { ...session, draft: toggle(session.draft, event.person) },
            snapshot,
          )
      }
      return { state: session, effects: [] }
    }
    case 'clear': {
      const edit = snapshot.columns.at(session.columnIndex - 1)?.edit
      if (session.kind === 'dateRange') {
        if (edit?.kind !== 'dateRange' || !canClear(edit))
          return { state: session, effects: [] }
        return reduceEditSession(
          session,
          { type: 'date-input', startText: '', endText: '', commit: false },
          snapshot,
        )
      }
      if (edit === undefined || edit.kind === 'text' || !canClear(edit))
        return { state: session, effects: [] }
      switch (session.kind) {
        case 'text':
          return { state: session, effects: [] }
        case 'options-single':
        case 'person-single':
          return applyPick({ ...session, draft: null }, snapshot)
        case 'options-multiple':
        case 'person-multiple':
          return applyPick({ ...session, draft: [] }, snapshot)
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
      return finish(session, snapshot)
    }
    case 'escape': {
      if (isEscapeCancelledByIme(event.input, event.composing))
        return { state: session, effects: [] }

      if (
        session.kind === 'options-multiple' ||
        session.kind === 'person-multiple'
      ) {
        return validateSessionDraft(session, snapshot) === undefined
          ? finish(session, snapshot)
          : discardSession({ ...session, focused: true }, session.header)
      }
      return {
        state: idleEditSession,
        effects: [{ kind: 'focus-table', origin: session.origin }],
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
      const commit = commitEffect(session, snapshot)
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
        { kind: 'focus-table', origin: session.origin },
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
      const commit = commitEffect(session, snapshot)
      const effects: EditEffect[] = []
      if (commit !== undefined) effects.push(commit)
      effects.push(
        {
          kind: 'move-active',
          rowIndex: event.rowIndex,
          columnIndex: event.columnIndex,
        },
        { kind: 'focus-table', origin: 'pointer' },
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
      const commit = commitEffect(session, snapshot)
      const next = startSession(snapshot, event)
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
        { kind: 'focus-table', origin: 'pointer' },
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
      const commit = commitEffect(session, snapshot)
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
