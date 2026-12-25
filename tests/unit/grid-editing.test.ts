import { describe, expect, it } from 'vitest'
import { assertValidMaxLength } from '../../packages/grid/src/write'
import {
  canStartEditing,
  isCellEditable,
} from '../../packages/grid/src/edit-access'
import { diffCommitErrors } from '../../packages/grid/src/cell-errors'
import {
  idleEditSession,
  type ActiveTextEditSession,
  type EditEvent,
  type GridEditSnapshot,
} from '../../packages/grid/src/edit-session'
import {
  isEnterCommitAllowed,
  isImeKeyEvent,
  isPrintableEditKey,
} from '../../packages/grid/src/edit-keys'
import { reduceEditSession } from '../../packages/grid/src/editing'
import type {
  DisplayRow,
  GridCellStatus,
  GridColumn,
} from '../../packages/grid/src/types'

type Item = {
  readonly id: string
  readonly title: string
  readonly notes: string
  readonly code: string
  readonly locked?: boolean
}

function makeItemRow(item: Item): DisplayRow<Item> {
  return {
    kind: 'item',
    id: item.id,
    row: item,
    depth: 0,
    expandable: false,
    expanded: false,
  }
}

function makeGroupRow(id: string): DisplayRow<Item> {
  return {
    kind: 'group',
    id,
    label: 'Group ' + id,
    count: 2,
    countLabel: '2 items',
    collapsed: false,
  }
}

function makeColumns(options?: {
  readonly validateNotes?: ((value: string) => string | undefined) | undefined
  readonly maxLength?: number | undefined
  readonly titleEditable?: boolean | undefined
  readonly includeNotes?: boolean | undefined
  readonly notesEditable?: boolean | undefined
  readonly notesHeader?: string | undefined
}): readonly GridColumn<Item>[] {
  const titleColumn: GridColumn<Item> = {
    id: 'title',
    header: 'Title',
    width: 240,
    minWidth: 120,
    maxWidth: 400,
    rowHeader: true,
    pinned: 'start',
    cell: (row) => ({ kind: 'link', text: row.title, onOpen: () => undefined }),
    edit:
      options?.titleEditable === false
        ? undefined
        : {
            kind: 'text',
            value: (row) => row.title,
            validate: (value) =>
              value.trim().length === 0 ? 'Title is required' : undefined,
          },
  }
  const notesColumn: GridColumn<Item> = {
    id: 'notes',
    header: options?.notesHeader ?? 'Notes',
    width: 220,
    minWidth: 120,
    maxWidth: 400,
    cell: (row) => ({ kind: 'text', text: row.notes }),
    edit:
      options?.notesEditable === false
        ? undefined
        : {
            kind: 'text',
            value: (row) => row.notes,
            maxLength: options?.maxLength,
            placeholder: 'Add notes',
            validate: options?.validateNotes,
          },
  }
  const codeColumn: GridColumn<Item> = {
    id: 'code',
    header: 'Code',
    width: 140,
    minWidth: 100,
    maxWidth: 200,
    cell: (row) => ({ kind: 'text', text: row.code }),
  }
  return options?.includeNotes === false
    ? [titleColumn, codeColumn]
    : [titleColumn, notesColumn, codeColumn]
}

function makeSnapshot(options?: {
  readonly rows?: readonly (DisplayRow<Item> | undefined)[] | undefined
  readonly columns?: readonly GridColumn<Item>[] | undefined
  readonly enabled?: boolean | undefined
  readonly canEdit?: ((row: Item, columnId: string) => boolean) | undefined
  readonly statuses?: ReadonlyMap<string, GridCellStatus> | undefined
  readonly loadedRowIndices?: readonly number[] | undefined
}): GridEditSnapshot<Item> {
  const rows = options?.rows ?? [
    makeItemRow({
      id: 'r0',
      title: 'Release plan',
      notes: 'Initial note',
      code: 'WEB-1',
    }),
    makeItemRow({
      id: 'r1',
      title: 'Locked row',
      notes: 'Read only',
      code: 'WEB-2',
      locked: true,
    }),
    makeGroupRow('g1'),
    undefined,
  ]
  const columns = options?.columns ?? makeColumns()
  const loadedRowIndices =
    options?.loadedRowIndices ?? rows.map((_, index) => index)
  return {
    enabled: options?.enabled ?? true,
    rowCount: rows.length,
    columnCount: columns.length + 1,
    columns,
    getRow: (index) => rows[index],
    loadedRowIndices,
    canEdit:
      options?.canEdit ??
      ((row, columnId) => row.locked !== true && columnId !== 'code'),
    cellStatus: (rowId, columnId) =>
      options?.statuses?.get(rowId + ':' + columnId),
  }
}

function expectEditing(
  session: ReturnType<typeof reduceEditSession>['state'],
): ActiveTextEditSession {
  if (session.status !== 'editing' || session.kind !== 'text')
    throw new Error('Expected active editing session')
  return session
}

const keyboardFocus = { kind: 'focus-table', origin: 'keyboard' }

describe('key classification and maxLength validation', () => {
  it('validates positive integer maxLength values', () => {
    expect(() => {
      assertValidMaxLength(undefined)
    }).not.toThrow()
    expect(() => {
      assertValidMaxLength(1)
    }).not.toThrow()
    expect(() => {
      assertValidMaxLength(120)
    }).not.toThrow()
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => {
        assertValidMaxLength(bad)
      }).toThrow(RangeError)
    }
  })

  it('classifies printable navigation keys and rejects IME, modifiers, and space', () => {
    expect(isPrintableEditKey({ key: 'a' })).toBe(true)
    expect(isPrintableEditKey({ key: 'A', shiftKey: true })).toBe(true)
    expect(isPrintableEditKey({ key: '中' })).toBe(true)
    expect(isPrintableEditKey({ key: ' ' })).toBe(false)
    expect(isPrintableEditKey({ key: 'a', ctrlKey: true })).toBe(false)
    expect(isPrintableEditKey({ key: 'a', metaKey: true })).toBe(false)
    expect(isPrintableEditKey({ key: 'a', altKey: true })).toBe(false)
    expect(isPrintableEditKey({ key: 'a', isComposing: true })).toBe(false)
    expect(isPrintableEditKey({ key: 'a', keyCode: 229 })).toBe(false)
    expect(isPrintableEditKey({ key: 'Process' })).toBe(false)
    expect(isPrintableEditKey({ key: 'Dead' })).toBe(false)
    expect(isPrintableEditKey({ key: 'Enter' })).toBe(false)
    expect(isPrintableEditKey({ key: 'a' }, true)).toBe(false)

    expect(isImeKeyEvent({ key: 'Process' })).toBe(true)
    expect(isImeKeyEvent({ key: 'Dead' })).toBe(true)
    expect(isImeKeyEvent({ key: 'a', isComposing: true })).toBe(true)
    expect(isImeKeyEvent({ key: 'a', keyCode: 229 })).toBe(true)
    expect(isImeKeyEvent({ key: 'a' }, true)).toBe(true)
    expect(isImeKeyEvent({ key: 'a' })).toBe(false)
  })

  it('guards Enter commit against IME composition in all three browser orders', () => {
    expect(isEnterCommitAllowed({ key: 'Enter' }, false)).toBe(true)
    expect(isEnterCommitAllowed({ key: 'Enter' }, true)).toBe(false)
    expect(
      isEnterCommitAllowed({ key: 'Enter', isComposing: true }, false),
    ).toBe(false)
    expect(isEnterCommitAllowed({ key: 'Enter', keyCode: 229 }, false)).toBe(
      false,
    )
    expect(isEnterCommitAllowed({ key: 'a' }, false)).toBe(false)
  })
})

describe('editability and entry transitions', () => {
  it('evaluates cell editability and pending blocks precisely', () => {
    const statuses = new Map<string, GridCellStatus>([
      ['r0:notes', 'pending'],
      ['r0:title', { error: 'Conflict' }],
    ])
    const snapshot = makeSnapshot({ statuses })

    expect(isCellEditable(snapshot, 0, 1)).toBe(true)
    expect(isCellEditable(snapshot, 0, 2)).toBe(true)
    expect(isCellEditable(snapshot, 0, 3)).toBe(false) // no edit descriptor
    expect(isCellEditable(snapshot, 0, 0)).toBe(false) // selection column
    expect(isCellEditable(snapshot, -1, 1)).toBe(false) // header row
    expect(isCellEditable(snapshot, 1, 2)).toBe(false) // canEdit false
    expect(isCellEditable(snapshot, 2, 1)).toBe(false) // group row
    expect(isCellEditable(snapshot, 3, 1)).toBe(false) // unloaded row
    expect(isCellEditable(makeSnapshot({ enabled: false }), 0, 1)).toBe(false)

    // Pending cells remain structurally editable (not aria-readonly) but block re-entry.
    expect(canStartEditing(snapshot, 0, 2)).toBe(false)
    // Error cells stay editable so the user can retry.
    expect(canStartEditing(snapshot, 0, 1)).toBe(true)
  })

  it('opens non-title editable cell on Enter and leaves title activation to navigation', () => {
    const snapshot = makeSnapshot()
    const nonTitle = reduceEditSession(
      idleEditSession,
      { type: 'enter-key', rowIndex: 0, columnIndex: 2 },
      snapshot,
    )
    const session = expectEditing(nonTitle.state)
    expect(session).toEqual({
      status: 'editing',
      kind: 'text',
      rowIndex: 0,
      columnIndex: 2,
      rowId: 'r0',
      columnId: 'notes',
      header: 'Notes',
      origin: 'keyboard',
      entry: 'replace-all',
      previous: 'Initial note',
      draft: 'Initial note',
      composing: false,
      maxLength: undefined,
      placeholder: 'Add notes',
      error: undefined,
      underlyingChanged: false,
      focused: true,
    })
    expect(nonTitle.effects).toEqual([
      { kind: 'reveal', rowIndex: 0, columnIndex: 2 },
      { kind: 'focus-editor', selectAll: true },
    ])

    // Enter on rowHeader never enters editing even when title is editable.
    const rowHeader = reduceEditSession(
      idleEditSession,
      { type: 'enter-key', rowIndex: 0, columnIndex: 1 },
      snapshot,
    )
    expect(rowHeader.state).toEqual(idleEditSession)
    expect(rowHeader.effects).toEqual([])

    // Pending, read-only, selection, and header cells ignore Enter.
    const pendingSnap = makeSnapshot({
      statuses: new Map([['r0:notes', 'pending']]),
    })
    for (const [snap, rowIndex, columnIndex] of [
      [pendingSnap, 0, 2],
      [snapshot, 0, 3],
      [snapshot, 1, 2],
      [snapshot, 0, 0],
      [snapshot, -1, 2],
      [snapshot, 2, 2],
      [snapshot, 3, 2],
    ] as const) {
      const res = reduceEditSession(
        idleEditSession,
        { type: 'enter-key', rowIndex, columnIndex },
        snap,
      )
      expect(res.state).toEqual(idleEditSession)
      expect(res.effects).toEqual([])
    }
  })

  it('opens editable body cells (including rowHeader) on F2 and no-ops otherwise', () => {
    const snapshot = makeSnapshot()
    const onTitle = reduceEditSession(
      idleEditSession,
      { type: 'f2-key', rowIndex: 0, columnIndex: 1 },
      snapshot,
    )
    expect(expectEditing(onTitle.state)).toMatchObject({
      rowIndex: 0,
      columnIndex: 1,
      columnId: 'title',
      origin: 'keyboard',
      entry: 'replace-all',
      previous: 'Release plan',
      draft: 'Release plan',
    })
    expect(onTitle.effects).toEqual([
      { kind: 'reveal', rowIndex: 0, columnIndex: 1 },
      { kind: 'focus-editor', selectAll: true },
    ])

    const pendingSnap = makeSnapshot({
      statuses: new Map([['r0:title', 'pending']]),
    })
    for (const [snap, rowIndex, columnIndex] of [
      [snapshot, -1, 1], // header uses resize, not edit
      [snapshot, 0, 0], // selection cell
      [snapshot, 0, 3], // read-only column
      [snapshot, 1, 1], // read-only row
      [makeSnapshot({ enabled: false }), 0, 1], // read-only grid
      [pendingSnap, 0, 1], // pending cell
      [snapshot, 2, 1], // group row
      [snapshot, 3, 1], // unloaded row
    ] as const) {
      const res = reduceEditSession(
        idleEditSession,
        { type: 'f2-key', rowIndex, columnIndex },
        snap,
      )
      expect(res.state).toEqual(idleEditSession)
      expect(res.effects).toEqual([])
    }
  })

  it('edits on click of an already-active non-link cell, and on first click of trailing affordance', () => {
    const snapshot = makeSnapshot()

    // Inactive cell click does not enter editing.
    const inactive = reduceEditSession(
      idleEditSession,
      {
        type: 'click-active-cell',
        rowIndex: 0,
        columnIndex: 2,
        wasActive: false,
      },
      snapshot,
    )
    expect(inactive.state).toEqual(idleEditSession)

    // Linked title text click does not enter editing even when already active.
    const linkText = reduceEditSession(
      idleEditSession,
      {
        type: 'click-active-cell',
        rowIndex: 0,
        columnIndex: 1,
        wasActive: true,
        isLinkText: true,
      },
      snapshot,
    )
    expect(linkText.state).toEqual(idleEditSession)

    // Already-active editable cell enters editing.
    const activeClick = reduceEditSession(
      idleEditSession,
      {
        type: 'click-active-cell',
        rowIndex: 0,
        columnIndex: 2,
        wasActive: true,
      },
      snapshot,
    )
    expect(expectEditing(activeClick.state)).toMatchObject({
      columnId: 'notes',
      origin: 'pointer',
      entry: 'replace-all',
      previous: 'Initial note',
      draft: 'Initial note',
    })
    expect(activeClick.effects).toEqual([
      { kind: 'reveal', rowIndex: 0, columnIndex: 2 },
      { kind: 'focus-editor', selectAll: true },
    ])

    // First click on trailing Pencil affordance activates, reveals, and opens editor.
    const affordance = reduceEditSession(
      idleEditSession,
      { type: 'click-affordance', rowIndex: 0, columnIndex: 1 },
      snapshot,
    )
    expect(expectEditing(affordance.state)).toMatchObject({
      rowIndex: 0,
      columnIndex: 1,
      columnId: 'title',
      origin: 'pointer',
      entry: 'replace-all',
    })
    expect(affordance.effects).toEqual([
      { kind: 'move-active', rowIndex: 0, columnIndex: 1 },
      { kind: 'reveal', rowIndex: 0, columnIndex: 1 },
      { kind: 'focus-editor', selectAll: true },
    ])
  })

  it('starts typed editing on printable keys including rowHeader, enforcing maxLength and validation', () => {
    const snapshot = makeSnapshot({
      columns: makeColumns({
        maxLength: 1,
        validateNotes: (v) => (v.length < 3 ? 'Too short' : undefined),
      }),
    })
    const typedTitle = reduceEditSession(
      idleEditSession,
      {
        type: 'printable-key',
        rowIndex: 0,
        columnIndex: 1,
        input: { key: 'X', shiftKey: true },
      },
      snapshot,
    )
    expect(expectEditing(typedTitle.state)).toMatchObject({
      columnId: 'title',
      origin: 'keyboard',
      entry: 'typed',
      previous: 'Release plan',
      draft: 'X',
      error: undefined,
    })
    expect(typedTitle.effects).toEqual([
      { kind: 'reveal', rowIndex: 0, columnIndex: 1 },
      { kind: 'focus-editor', selectAll: false },
    ])

    const typedNotes = reduceEditSession(
      idleEditSession,
      {
        type: 'printable-key',
        rowIndex: 0,
        columnIndex: 2,
        input: { key: 'a' },
      },
      snapshot,
    )
    expect(expectEditing(typedNotes.state)).toMatchObject({
      columnId: 'notes',
      origin: 'keyboard',
      entry: 'typed',
      previous: 'Initial note',
      draft: 'a',
      maxLength: 1,
      error: 'Too short',
    })

    // Non-printable / IME / modifier / space keys are ignored.
    for (const input of [
      { key: ' ' },
      { key: 'c', ctrlKey: true },
      { key: 'v', metaKey: true },
      { key: 'a', altKey: true },
      { key: 'a', isComposing: true },
      { key: 'Process' },
      { key: 'Dead' },
      { key: 'a', keyCode: 229 },
      { key: 'Backspace' },
    ]) {
      const res = reduceEditSession(
        idleEditSession,
        { type: 'printable-key', rowIndex: 0, columnIndex: 2, input },
        snapshot,
      )
      expect(res.state).toEqual(idleEditSession)
      expect(res.effects).toEqual([])
    }
  })
})

describe('active editing transitions', () => {
  const validatedColumns = makeColumns({
    maxLength: 12,
    validateNotes: (value) =>
      value.trim().length < 3 ? 'Must be at least 3 characters' : undefined,
  })

  function openNotes(snapshot = makeSnapshot({ columns: validatedColumns })) {
    const res = reduceEditSession(
      idleEditSession,
      { type: 'enter-key', rowIndex: 0, columnIndex: 2 },
      snapshot,
    )
    return { session: expectEditing(res.state), snapshot }
  }

  it('checks permission and pending status again before a single write', () => {
    const { session, snapshot } = openNotes()
    const { state } = reduceEditSession(
      session,
      { type: 'change', value: 'Changed' },
      snapshot,
    )
    for (const reason of ['pending', 'read-only'] as const) {
      const result = reduceEditSession(
        state,
        { type: 'enter', input: { key: 'Enter' }, composing: false },
        {
          ...snapshot,
          canEdit: () => reason !== 'read-only',
          cellStatus: () => 'pending',
        },
      )
      expect(result.effects).toEqual([
        { kind: 'skip', skipped: { rowId: 'r0', columnId: 'notes', reason } },
        { kind: 'focus-table', origin: 'keyboard' },
      ])
    }
  })

  it('returns focus according to the opener unless another press takes focus', () => {
    const snapshot = makeSnapshot()
    const cell = { rowIndex: 0, columnIndex: 2 }
    const other = { rowIndex: 0, columnIndex: 3 }
    for (const [event, origin] of [
      [{ type: 'enter-key', ...cell }, 'keyboard'],
      [{ type: 'f2-key', ...cell }, 'keyboard'],
      [{ type: 'printable-key', input: { key: 'x' }, ...cell }, 'keyboard'],
      [{ type: 'click-active-cell', wasActive: true, ...cell }, 'pointer'],
      [{ type: 'click-affordance', ...cell }, 'pointer'],
    ] as const) {
      const { state } = reduceEditSession(idleEditSession, event, snapshot)
      expect(expectEditing(state).origin).toBe(origin)
      for (const exit of [
        { type: 'enter', input: { key: 'Enter' }, composing: false },
        { type: 'escape' },
        { type: 'tab', shiftKey: false },
        { type: 'tab', shiftKey: true },
        { type: 'result-change' },
        { type: 'sync' },
      ] as const) {
        const result = reduceEditSession(state, exit, {
          ...snapshot,
          enabled: exit.type !== 'sync',
        })
        expect(result.state).toBe(idleEditSession)
        expect(result.effects.at(-1)).toEqual({ kind: 'focus-table', origin })
      }
      for (const type of ['pointer-down-cell', 'click-affordance'] as const) {
        const result = reduceEditSession(state, { type, ...other }, snapshot)
        expect(result.effects.at(-1)).toEqual({
          kind: 'focus-table',
          origin: 'pointer',
        })
      }
    }
  })

  it('updates draft, enforces maxLength, and re-evaluates validation on change', () => {
    const { session, snapshot } = openNotes()
    const invalid = reduceEditSession(
      session,
      { type: 'change', value: 'ab' },
      snapshot,
    )
    const invalidSession = expectEditing(invalid.state)
    expect(invalidSession.draft).toBe('ab')
    expect(invalidSession.error).toBe('Must be at least 3 characters')
    expect(invalid.effects).toEqual([])

    const clamped = reduceEditSession(
      invalidSession,
      { type: 'change', value: '123456789012345' },
      snapshot,
    )
    const clampedSession = expectEditing(clamped.state)
    expect(clampedSession.draft).toBe('123456789012')
    expect(clampedSession.error).toBeUndefined()
  })

  it('mirrors composing input without validation until composition ends', () => {
    const validated: string[] = []
    const columns = makeColumns({
      maxLength: 4,
      validateNotes(value) {
        validated.push(value)
        return value === 'zhon' ? 'Incomplete' : undefined
      },
    })
    const { session, snapshot } = openNotes(makeSnapshot({ columns }))
    validated.length = 0
    const value = 'zhongguo'
    const composing = expectEditing(
      reduceEditSession(
        session,
        { type: 'change', value, composing: true },
        snapshot,
      ).state,
    )
    expect(composing.draft).toBe(value)
    for (const event of [
      { type: 'sync' },
      { type: 'enter', input: { key: 'Enter' }, composing: false },
      { type: 'tab', shiftKey: false },
      { type: 'escape' },
    ] as const) {
      expect(reduceEditSession(composing, event, snapshot)).toEqual({
        state: composing,
        effects: [],
      })
    }
    expect(validated).toEqual([])
    const ended = reduceEditSession(
      composing,
      { type: 'change', value, composing: false },
      snapshot,
    )
    expect(ended.state).toMatchObject({
      draft: 'zhon',
      error: 'Incomplete',
      composing: false,
    })
    expect(validated).toEqual(['zhon'])
    const outside = reduceEditSession(
      composing,
      { type: 'pointer-down-outside' },
      snapshot,
    )
    expect(outside.state).toMatchObject({
      draft: 'zhon',
      error: 'Incomplete',
      focused: false,
    })
    expect(outside.effects).toEqual([])
  })

  it.each([
    ['abc😀', 'abc'],
    ['ab😀x', 'ab😀'],
    ['😀😀x', '😀😀'],
  ])(
    'limits %s to four UTF-16 units without splitting pairs',
    (value, expected) => {
      const { session, snapshot } = openNotes(
        makeSnapshot({ columns: makeColumns({ maxLength: 4 }) }),
      )
      const change = { type: 'change', value } as const
      const composing = reduceEditSession(
        session,
        { ...change, composing: true },
        snapshot,
      )
      for (const start of [session, composing.state]) {
        const result = reduceEditSession(start, change, snapshot)
        expect(expectEditing(result.state).draft).toBe(expected)
      }
    },
  )

  it('handles Enter commit, no-op elision, invalid hold, and IME guard', () => {
    const { session, snapshot } = openNotes()

    // No-op elision: unchanged valid draft exits without invoking commit.
    const unchanged = reduceEditSession(
      session,
      { type: 'enter', input: { key: 'Enter' }, composing: false },
      snapshot,
    )
    expect(unchanged.state).toEqual(idleEditSession)
    expect(unchanged.effects).toEqual([keyboardFocus])

    // Changed valid draft commits immediately with frozen previous.
    const changed = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'Updated' }, snapshot)
        .state,
    )
    // IME composition guards block Enter commit in all forms.
    for (const ev of [
      { type: 'enter', input: { key: 'Enter' }, composing: true },
      {
        type: 'enter',
        input: { key: 'Enter', isComposing: true },
        composing: false,
      },
      {
        type: 'enter',
        input: { key: 'Enter', keyCode: 229 },
        composing: false,
      },
    ] as const satisfies readonly EditEvent[]) {
      const blocked = reduceEditSession(changed, ev, snapshot)
      expect(blocked.state).toBe(changed)
      expect(blocked.effects).toEqual([])
    }

    const committed = reduceEditSession(
      changed,
      { type: 'enter', input: { key: 'Enter' }, composing: false },
      snapshot,
    )
    expect(committed.state).toEqual(idleEditSession)
    expect(committed.effects).toEqual([
      {
        kind: 'commit',
        commit: {
          kind: 'text',
          rowId: 'r0',
          columnId: 'notes',
          value: 'Updated',
          previous: 'Initial note',
        },
      },
      keyboardFocus,
    ])

    // Invalid draft stays open and focused on Enter.
    const invalid = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'x' }, snapshot)
        .state,
    )
    const held = reduceEditSession(
      invalid,
      { type: 'enter', input: { key: 'Enter' }, composing: false },
      snapshot,
    )
    expect(expectEditing(held.state)).toMatchObject({
      draft: 'x',
      error: 'Must be at least 3 characters',
      focused: true,
    })
    expect(held.effects).toEqual([{ kind: 'focus-editor', selectAll: false }])
  })

  it('discards valid and invalid drafts on Escape, respecting inner IME composition', () => {
    const { session, snapshot } = openNotes()
    const changed = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'Changed' }, snapshot)
        .state,
    )
    const duringIme = reduceEditSession(
      changed,
      { type: 'escape', input: { key: 'Escape' }, composing: true },
      snapshot,
    )
    expect(duringIme.state).toBe(changed)
    expect(duringIme.effects).toEqual([])

    const escValid = reduceEditSession(changed, { type: 'escape' }, snapshot)
    expect(escValid.state).toEqual(idleEditSession)
    expect(escValid.effects).toEqual([keyboardFocus])

    const invalid = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'x' }, snapshot)
        .state,
    )
    const escInvalid = reduceEditSession(invalid, { type: 'escape' }, snapshot)
    expect(escInvalid.state).toEqual(idleEditSession)
    expect(escInvalid.effects).toEqual([keyboardFocus])
  })

  it('handles Tab and Shift+Tab movement (including bounds and read-only neighbors) and blocks invalid exit', () => {
    const { session, snapshot } = openNotes()
    const changed = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'Tabbed' }, snapshot)
        .state,
    )

    // Tab moves right to column 3 (read-only code column) without auto-opening.
    const tabRight = reduceEditSession(
      changed,
      { type: 'tab', shiftKey: false },
      snapshot,
    )
    expect(tabRight.state).toEqual(idleEditSession)
    expect(tabRight.effects).toEqual([
      {
        kind: 'commit',
        commit: {
          kind: 'text',
          rowId: 'r0',
          columnId: 'notes',
          value: 'Tabbed',
          previous: 'Initial note',
        },
      },
      { kind: 'move-active', rowIndex: 0, columnIndex: 3 },
      { kind: 'reveal', rowIndex: 0, columnIndex: 3 },
      keyboardFocus,
    ])

    // Shift+Tab moves left to column 1 (unchanged -> no commit).
    const tabLeft = reduceEditSession(
      session,
      { type: 'tab', shiftKey: true },
      snapshot,
    )
    expect(tabLeft.state).toEqual(idleEditSession)
    expect(tabLeft.effects).toEqual([
      { kind: 'move-active', rowIndex: 0, columnIndex: 1 },
      { kind: 'reveal', rowIndex: 0, columnIndex: 1 },
      keyboardFocus,
    ])

    // Boundary clamping: Shift+Tab from column 1 reaches column 0; Tab from last column stays put.
    const atTitle = expectEditing(
      reduceEditSession(
        idleEditSession,
        { type: 'f2-key', rowIndex: 0, columnIndex: 1 },
        snapshot,
      ).state,
    )
    expect(
      reduceEditSession(atTitle, { type: 'tab', shiftKey: true }, snapshot)
        .effects,
    ).toContainEqual({ kind: 'move-active', rowIndex: 0, columnIndex: 0 })

    const lastEditableSnap = makeSnapshot({
      columns: makeColumns({ includeNotes: true }).slice(0, 2),
    })
    const atLast = expectEditing(
      reduceEditSession(
        idleEditSession,
        { type: 'enter-key', rowIndex: 0, columnIndex: 2 },
        lastEditableSnap,
      ).state,
    )
    expect(
      reduceEditSession(
        atLast,
        { type: 'tab', shiftKey: false },
        lastEditableSnap,
      ).effects,
    ).toContainEqual({ kind: 'move-active', rowIndex: 0, columnIndex: 2 })

    // Invalid draft blocks Tab and Shift+Tab.
    const invalid = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'x' }, snapshot)
        .state,
    )
    for (const shiftKey of [false, true]) {
      const blocked = reduceEditSession(
        invalid,
        { type: 'tab', shiftKey },
        snapshot,
      )
      expect(expectEditing(blocked.state)).toMatchObject({
        draft: 'x',
        error: 'Must be at least 3 characters',
        focused: true,
      })
      expect(blocked.effects).toEqual([
        { kind: 'focus-editor', selectAll: false },
      ])
    }
  })

  it('handles pointer down on another cell inside the same grid (valid vs invalid)', () => {
    const { session, snapshot } = openNotes()
    const changed = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'Clicked' }, snapshot)
        .state,
    )

    // Same cell pointer down is a no-op.
    const same = reduceEditSession(
      changed,
      { type: 'pointer-down-cell', rowIndex: 0, columnIndex: 2 },
      snapshot,
    )
    expect(same.state).toBe(changed)
    expect(same.effects).toEqual([])

    // Another cell with valid draft commits, closes, activates clicked cell, and focuses table.
    const moved = reduceEditSession(
      changed,
      { type: 'pointer-down-cell', rowIndex: 1, columnIndex: 1 },
      snapshot,
    )
    expect(moved.state).toEqual(idleEditSession)
    expect(moved.effects).toEqual([
      {
        kind: 'commit',
        commit: {
          kind: 'text',
          rowId: 'r0',
          columnId: 'notes',
          value: 'Clicked',
          previous: 'Initial note',
        },
      },
      { kind: 'move-active', rowIndex: 1, columnIndex: 1 },
      { kind: 'focus-table', origin: 'pointer' },
    ])

    // Another cell with invalid draft keeps editor open and refocuses it.
    const invalid = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'x' }, snapshot)
        .state,
    )
    const held = reduceEditSession(
      invalid,
      { type: 'pointer-down-cell', rowIndex: 1, columnIndex: 1 },
      snapshot,
    )
    expect(expectEditing(held.state)).toMatchObject({
      rowIndex: 0,
      columnIndex: 2,
      error: 'Must be at least 3 characters',
      focused: true,
    })
    expect(held.effects).toEqual([
      { kind: 'reveal', rowIndex: 0, columnIndex: 2 },
      { kind: 'focus-editor', selectAll: false },
    ])
  })

  it('handles pointer down outside the grid without stealing focus and supports grid re-entry', () => {
    const { session, snapshot } = openNotes()
    const changed = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'Outside' }, snapshot)
        .state,
    )

    // Valid draft commits and closes without focusing the table.
    const committed = reduceEditSession(
      changed,
      { type: 'pointer-down-outside' },
      snapshot,
    )
    expect(committed.state).toEqual(idleEditSession)
    expect(committed.effects).toEqual([
      {
        kind: 'commit',
        commit: {
          kind: 'text',
          rowId: 'r0',
          columnId: 'notes',
          value: 'Outside',
          previous: 'Initial note',
        },
      },
    ])

    // Unchanged valid draft closes silently with zero effects.
    const unchanged = reduceEditSession(
      session,
      { type: 'pointer-down-outside' },
      snapshot,
    )
    expect(unchanged.state).toEqual(idleEditSession)
    expect(unchanged.effects).toEqual([])

    // Invalid draft stays open and unfocused with zero effects (never steals focus).
    const invalid = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'x' }, snapshot)
        .state,
    )
    const outsideInvalid = reduceEditSession(
      invalid,
      { type: 'pointer-down-outside' },
      snapshot,
    )
    const unfocused = expectEditing(outsideInvalid.state)
    expect(unfocused).toMatchObject({
      rowIndex: 0,
      columnIndex: 2,
      draft: 'x',
      error: 'Must be at least 3 characters',
      focused: false,
    })
    expect(outsideInvalid.effects).toEqual([])

    // Re-entering the grid reveals and focuses the open invalid editor.
    const reentered = reduceEditSession(
      unfocused,
      { type: 'reenter-grid' },
      snapshot,
    )
    expect(expectEditing(reentered.state).focused).toBe(true)
    expect(reentered.effects).toEqual([
      { kind: 'reveal', rowIndex: 0, columnIndex: 2 },
      { kind: 'focus-editor', selectAll: false },
    ])

    // Directly focusing the editor reveals it and marks focused.
    const directFocus = reduceEditSession(
      unfocused,
      { type: 'focus-editor' },
      snapshot,
    )
    expect(expectEditing(directFocus.state).focused).toBe(true)
    expect(directFocus.effects).toEqual([
      { kind: 'reveal', rowIndex: 0, columnIndex: 2 },
    ])
  })

  it('handles clicking an affordance while another cell is editing', () => {
    const { session, snapshot } = openNotes()
    const changed = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'Saved' }, snapshot)
        .state,
    )

    // Valid draft commits and immediately opens the clicked affordance's editor.
    const switched = reduceEditSession(
      changed,
      { type: 'click-affordance', rowIndex: 0, columnIndex: 1 },
      snapshot,
    )
    expect(expectEditing(switched.state)).toMatchObject({
      rowIndex: 0,
      columnIndex: 1,
      columnId: 'title',
      origin: 'pointer',
      entry: 'replace-all',
    })
    expect(switched.effects).toEqual([
      {
        kind: 'commit',
        commit: {
          kind: 'text',
          rowId: 'r0',
          columnId: 'notes',
          value: 'Saved',
          previous: 'Initial note',
        },
      },
      { kind: 'move-active', rowIndex: 0, columnIndex: 1 },
      { kind: 'reveal', rowIndex: 0, columnIndex: 1 },
      { kind: 'focus-editor', selectAll: true },
    ])

    // Invalid draft blocks switching to another affordance.
    const invalid = expectEditing(
      reduceEditSession(session, { type: 'change', value: 'x' }, snapshot)
        .state,
    )
    const blocked = reduceEditSession(
      invalid,
      { type: 'click-affordance', rowIndex: 0, columnIndex: 1 },
      snapshot,
    )
    expect(expectEditing(blocked.state)).toMatchObject({
      rowIndex: 0,
      columnIndex: 2,
      columnId: 'notes',
      focused: true,
    })
    expect(blocked.effects).toEqual([
      { kind: 'reveal', rowIndex: 0, columnIndex: 2 },
      { kind: 'focus-editor', selectAll: false },
    ])
  })
})

describe('asynchronous data, permission, layout, and result disruptions', () => {
  it('handles underlying row updates: unrelated column, clean draft adoption, and dirty draft conflict preservation', () => {
    const columns = makeColumns({
      validateNotes: (value) =>
        value.trim().length < 3 ? 'Too short' : undefined,
    })
    const baseSnapshot = makeSnapshot({ columns })
    const clean = expectEditing(
      reduceEditSession(
        idleEditSession,
        { type: 'enter-key', rowIndex: 0, columnIndex: 2 },
        baseSnapshot,
      ).state,
    )

    // 1. Unrelated column updates -> exact no-op.
    const unrelatedSnap = makeSnapshot({
      columns,
      rows: [
        makeItemRow({
          id: 'r0',
          title: 'Renamed title',
          notes: 'Initial note',
          code: 'WEB-1',
        }),
      ],
    })
    const unrelated = reduceEditSession(clean, { type: 'sync' }, unrelatedSnap)
    expect(unrelated.state).toBe(clean)
    expect(unrelated.effects).toEqual([])

    // 2. Same column changes while draft is clean -> adopt as both previous and draft, re-validate.
    const cleanUpdatedSnap = makeSnapshot({
      columns,
      rows: [
        makeItemRow({
          id: 'r0',
          title: 'Release plan',
          notes: 'no',
          code: 'WEB-1',
        }),
      ],
    })
    const adopted = reduceEditSession(clean, { type: 'sync' }, cleanUpdatedSnap)
    expect(expectEditing(adopted.state)).toMatchObject({
      previous: 'no',
      draft: 'no',
      error: 'Too short',
      underlyingChanged: false,
    })
    expect(adopted.effects).toEqual([])

    // 3. Same column changes while draft is dirty -> preserve draft & original previous, flag underlyingChanged.
    const dirty = expectEditing(
      reduceEditSession(
        clean,
        { type: 'change', value: 'My draft' },
        baseSnapshot,
      ).state,
    )
    const conflictingSnap = makeSnapshot({
      columns,
      rows: [
        makeItemRow({
          id: 'r0',
          title: 'Release plan',
          notes: 'Server push',
          code: 'WEB-1',
        }),
      ],
    })
    const conflicted = reduceEditSession(
      dirty,
      { type: 'sync' },
      conflictingSnap,
    )
    const conflictedSession = expectEditing(conflicted.state)
    expect(conflictedSession).toMatchObject({
      previous: 'Initial note',
      draft: 'My draft',
      underlyingChanged: true,
      error: undefined,
    })
    // Subsequent Enter still commits with original frozen baseline previous.
    const committed = reduceEditSession(
      conflictedSession,
      { type: 'enter', input: { key: 'Enter' }, composing: false },
      conflictingSnap,
    )
    expect(committed.effects).toContainEqual({
      kind: 'commit',
      commit: {
        kind: 'text',
        rowId: 'r0',
        columnId: 'notes',
        value: 'My draft',
        previous: 'Initial note',
      },
    })
  })

  it('cancels immediately on lost permission (silent when clean, announced when dirty, respects focus)', () => {
    const baseSnapshot = makeSnapshot()
    const clean = expectEditing(
      reduceEditSession(
        idleEditSession,
        { type: 'enter-key', rowIndex: 0, columnIndex: 2 },
        baseSnapshot,
      ).state,
    )
    const revokedSnap = makeSnapshot({ canEdit: () => false })

    const revokedClean = reduceEditSession(clean, { type: 'sync' }, revokedSnap)
    expect(revokedClean.state).toEqual(idleEditSession)
    expect(revokedClean.effects).toEqual([keyboardFocus])

    const dirty = expectEditing(
      reduceEditSession(
        clean,
        { type: 'change', value: 'Edited' },
        baseSnapshot,
      ).state,
    )
    const revokedDirty = reduceEditSession(dirty, { type: 'sync' }, revokedSnap)
    expect(revokedDirty.state).toEqual(idleEditSession)
    expect(revokedDirty.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
      keyboardFocus,
    ])

    // Unfocused invalid draft whose permission is revoked does not steal focus.
    const unfocusedDirty: ActiveTextEditSession = { ...dirty, focused: false }
    const revokedUnfocused = reduceEditSession(
      unfocusedDirty,
      { type: 'sync' },
      revokedSnap,
    )
    expect(revokedUnfocused.state).toEqual(idleEditSession)
    expect(revokedUnfocused.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
    ])
  })

  it('cancels immediately on removed column or lost edit descriptor', () => {
    const baseSnapshot = makeSnapshot()
    const dirty = expectEditing(
      reduceEditSession(
        expectEditing(
          reduceEditSession(
            idleEditSession,
            { type: 'enter-key', rowIndex: 0, columnIndex: 2 },
            baseSnapshot,
          ).state,
        ),
        { type: 'change', value: 'Unsaved' },
        baseSnapshot,
      ).state,
    )

    const removedColumnSnap = makeSnapshot({
      columns: makeColumns({ includeNotes: false }),
    })
    const removed = reduceEditSession(
      dirty,
      { type: 'sync' },
      removedColumnSnap,
    )
    expect(removed.state).toEqual(idleEditSession)
    expect(removed.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
      keyboardFocus,
    ])

    const readOnlyColumnSnap = makeSnapshot({
      columns: makeColumns({ notesEditable: false }),
    })
    const lostEdit = reduceEditSession(
      dirty,
      { type: 'sync' },
      readOnlyColumnSnap,
    )
    expect(lostEdit.state).toEqual(idleEditSession)
    expect(lostEdit.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
      keyboardFocus,
    ])
  })

  it('cancels immediately on resultKey change (silent when clean, announced when dirty, no focus steal if unfocused)', () => {
    const snapshot = makeSnapshot()
    const clean = expectEditing(
      reduceEditSession(
        idleEditSession,
        { type: 'enter-key', rowIndex: 0, columnIndex: 2 },
        snapshot,
      ).state,
    )
    const dirty = expectEditing(
      reduceEditSession(clean, { type: 'change', value: 'Edited' }, snapshot)
        .state,
    )

    const cleanReset = reduceEditSession(
      clean,
      { type: 'result-change' },
      snapshot,
    )
    expect(cleanReset.state).toEqual(idleEditSession)
    expect(cleanReset.effects).toEqual([keyboardFocus])

    const dirtyReset = reduceEditSession(
      dirty,
      { type: 'result-change' },
      snapshot,
    )
    expect(dirtyReset.state).toEqual(idleEditSession)
    expect(dirtyReset.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
      keyboardFocus,
    ])

    const unfocusedReset = reduceEditSession(
      { ...dirty, focused: false },
      { type: 'result-change' },
      snapshot,
    )
    expect(unfocusedReset.state).toEqual(idleEditSession)
    expect(unfocusedReset.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
    ])
  })

  it('follows a moved row and column across a layout change while preserving a dirty draft', () => {
    const baseSnapshot = makeSnapshot()
    const dirty = expectEditing(
      reduceEditSession(
        expectEditing(
          reduceEditSession(
            idleEditSession,
            { type: 'enter-key', rowIndex: 0, columnIndex: 2 },
            baseSnapshot,
          ).state,
        ),
        { type: 'change', value: 'Kept draft' },
        baseSnapshot,
      ).state,
    )

    const [title, notes, code] = makeColumns()
    if (!title || !notes || !code) throw Error('Missing fixture column')
    const reorderedColumns = [title, code, notes]
    const shiftedSnap = makeSnapshot({
      columns: reorderedColumns,
      rows: [
        makeGroupRow('g0'),
        makeItemRow({
          id: 'r-other',
          title: 'Inserted above',
          notes: 'Other',
          code: 'WEB-9',
        }),
        makeItemRow({
          id: 'r0',
          title: 'Release plan',
          notes: 'Server also updated',
          code: 'WEB-1',
        }),
      ],
      loadedRowIndices: [0, 1, 2],
    })

    const res = reduceEditSession(dirty, { type: 'sync' }, shiftedSnap)
    expect(expectEditing(res.state)).toMatchObject({
      rowIndex: 2,
      columnIndex: 3,
      rowId: 'r0',
      columnId: 'notes',
      previous: 'Initial note',
      draft: 'Kept draft',
      underlyingChanged: true,
    })
    expect(res.effects).toEqual([
      { kind: 'move-active', rowIndex: 2, columnIndex: 3 },
    ])
  })

  it('cancels and clamps when the editing row vanishes or rowCount becomes 0', () => {
    const baseSnapshot = makeSnapshot({
      rows: [
        makeItemRow({ id: 'r0', title: 'A', notes: 'N0', code: '1' }),
        makeItemRow({ id: 'r1', title: 'B', notes: 'N1', code: '2' }),
        makeItemRow({ id: 'r2', title: 'C', notes: 'N2', code: '3' }),
      ],
    })
    const dirty = expectEditing(
      reduceEditSession(
        expectEditing(
          reduceEditSession(
            idleEditSession,
            { type: 'enter-key', rowIndex: 2, columnIndex: 2 },
            baseSnapshot,
          ).state,
        ),
        { type: 'change', value: 'Unsaved' },
        baseSnapshot,
      ).state,
    )

    // Vanished row shrinks from 3 rows to 2 rows -> clamp active row to 1.
    const vanishedSnap = makeSnapshot({
      rows: [
        makeItemRow({ id: 'r0', title: 'A', notes: 'N0', code: '1' }),
        makeItemRow({ id: 'r1', title: 'B', notes: 'N1', code: '2' }),
      ],
    })
    const vanished = reduceEditSession(dirty, { type: 'sync' }, vanishedSnap)
    expect(vanished.state).toEqual(idleEditSession)
    expect(vanished.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
      { kind: 'move-active', rowIndex: 1, columnIndex: 2 },
      keyboardFocus,
    ])

    // Vanished row clamping onto a group row clamps column to 0.
    const groupClampSnap = makeSnapshot({
      rows: [makeGroupRow('g0')],
    })
    const groupClamped = reduceEditSession(
      dirty,
      { type: 'sync' },
      groupClampSnap,
    )
    expect(groupClamped.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
      { kind: 'move-active', rowIndex: 0, columnIndex: 0 },
      keyboardFocus,
    ])

    // rowCount === 0 clamps activeRow to -1 (header row) and announces dirty discard.
    const emptySnap = makeSnapshot({ rows: [] })
    const emptied = reduceEditSession(dirty, { type: 'sync' }, emptySnap)
    expect(emptied.state).toEqual(idleEditSession)
    expect(emptied.effects).toEqual([
      { kind: 'announce-discarded', header: 'Notes' },
      { kind: 'move-active', rowIndex: -1, columnIndex: 2 },
      keyboardFocus,
    ])
  })
})

describe('commit error announcement diffing', () => {
  it('announces distinct (rowId, columnId, error) tuples once until cleared or changed', () => {
    const row: Item = { id: 'r0', title: 'A', notes: 'N', code: '1' }
    const first = diffCommitErrors(new Map(), [
      {
        row,
        rowId: 'r0',
        columnId: 'notes',
        header: 'Notes',
        status: { error: 'Conflict' },
      },
      {
        row,
        rowId: 'r0',
        columnId: 'notes',
        header: 'Notes',
        status: { error: 'Conflict' },
      },
      {
        row,
        rowId: 'r0',
        columnId: 'title',
        header: 'Title',
        status: 'pending',
      },
    ])
    expect(first.fresh).toEqual([
      {
        row,
        rowId: 'r0',
        columnId: 'notes',
        header: 'Notes',
        error: 'Conflict',
      },
    ])

    // Same error on next render produces no duplicate announcement.
    const repeat = diffCommitErrors(first.next, [
      {
        row,
        rowId: 'r0',
        columnId: 'notes',
        header: 'Notes',
        status: { error: 'Conflict' },
      },
    ])
    expect(repeat.fresh).toEqual([])

    // Changing to a different error message announces again.
    const changed = diffCommitErrors(repeat.next, [
      {
        row,
        rowId: 'r0',
        columnId: 'notes',
        header: 'Notes',
        status: { error: 'Forbidden' },
      },
    ])
    expect(changed.fresh).toHaveLength(1)
    expect(changed.fresh[0]?.error).toBe('Forbidden')

    // Clearing to pending/undefined and failing again with the same message announces again.
    const cleared = diffCommitErrors(changed.next, [
      {
        row,
        rowId: 'r0',
        columnId: 'notes',
        header: 'Notes',
        status: 'pending',
      },
    ])
    expect(cleared.fresh).toEqual([])
    const retried = diffCommitErrors(cleared.next, [
      {
        row,
        rowId: 'r0',
        columnId: 'notes',
        header: 'Notes',
        status: { error: 'Forbidden' },
      },
    ])
    expect(retried.fresh).toHaveLength(1)
  })
})
