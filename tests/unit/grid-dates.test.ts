import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { assertEditLabels } from '../../packages/grid/src/edit-labels'
import {
  idleEditSession,
  type EditEvent,
  type EditSession,
  type GridEditSnapshot,
} from '../../packages/grid/src/edit-session'
import { reduceEditSession } from '../../packages/grid/src/editing'
import type {
  GridColumn,
  GridDateRangeValue,
  GridDatesConfig,
  GridEmbeddedConfig,
  GridProps,
} from '../../packages/grid/src/types'

type Row = GridDateRangeValue
const start = { year: 2024, month: 2, day: 29 }
const end = { year: 2024, month: 3, day: 1 }
const dates: GridDatesConfig = {
  parse: () => undefined,
  today: start,
  weekStartsOn: 1,
  locale: 'en',
  calendar: { isNonWorking: () => false },
  labels: {
    startLabel: 'Start',
    endLabel: 'End',
    placeholder: 'YYYY-MM-DD',
    previousMonthLabel: 'Previous',
    nextMonthLabel: 'Next',
    clearLabel: 'Clear',
    invalidDateText: 'Invalid',
    invalidOrderText: 'Order',
    todayLabel: 'Today',
    nonWorkingLabel: 'Non-working',
    inRangeLabel: 'In range',
  },
}
const column = {
  id: 'schedule',
  header: 'Schedule',
  width: 180,
  minWidth: 80,
  maxWidth: 340,
  cell: () => ({ kind: 'date', text: '' }),
  edit: { kind: 'dateRange', value: (row: Row) => row },
} satisfies GridColumn<Row>
const other: GridColumn<Row> = { ...column, id: 'other', edit: undefined }
const grid: GridEditSnapshot<Row> = {
  dates,
  enabled: true,
  rowCount: 1,
  columnCount: 3,
  columns: [column, other],
  getRow: () => ({
    kind: 'item',
    id: 'item',
    row: { start },
    depth: 0,
    expanded: false,
    expandable: false,
  }),
  loadedRowIndices: [0],
  canEdit: () => true,
  cellStatus: () => undefined,
}
const pos = { rowIndex: 0, columnIndex: 1 }
const entry = { type: 'enter-key', ...pos } as const
const enter = {
  type: 'enter',
  input: { key: 'Enter' },
  composing: false,
} as const
const inside = {
  type: 'pointer-down-cell',
  rowIndex: 0,
  columnIndex: 2,
} as const
const outside = { type: 'pointer-down-outside' } as const
const focus = { kind: 'focus-table', origin: 'keyboard' }
const discard = { kind: 'announce-discarded', header: 'Schedule' }
const commit = {
  kind: 'commit',
  commit: {
    kind: 'dateRange',
    rowId: 'item',
    columnId: 'schedule',
    previous: { start },
    value: { start, end },
  },
}
const complete = '2024-02-29'
const last = '2024-03-01'
function input(startText: string, endText: string, commit = false): EditEvent {
  return { type: 'date-input', startText, endText, commit }
}
function step(
  session: EditSession,
  event: EditEvent,
  changes?: Partial<GridEditSnapshot<Row>>,
) {
  return reduceEditSession(session, event, { ...grid, ...changes })
}
const opened = step(idleEditSession, entry).state
const dirty = step(opened, input(complete, last)).state
const partial = step(opened, input(complete, '2024-')).state

describe('date range configuration', () => {
  it('requires calendar configuration for editable date columns', () => {
    type Editable = Extract<
      GridProps<Row>,
      { onCommit: (...args: never[]) => unknown; embedded?: undefined }
    >
    type Missing = Omit<Editable, 'columns' | 'dates'> & {
      columns: readonly [typeof column]
    }
    expectTypeOf<Missing>().not.toExtend<GridProps<Row>>()
    expectTypeOf<Missing & { dates: GridDatesConfig }>().toExtend<
      GridProps<Row>
    >()
    type Embedded = Extract<
      GridProps<Row>,
      { embedded: GridEmbeddedConfig; dates: GridDatesConfig }
    >
    expectTypeOf<Omit<Embedded, 'dates'>>().not.toExtend<GridProps<Row>>()
    expectTypeOf<Embedded>().not.toBeNever()
    const props = { columns: [column], onCommit: () => undefined }
    expect(() => {
      assertEditLabels(props)
    }).toThrow('GRID_DATES_CONFIG')
    expect(() => {
      assertEditLabels({ ...props, dates })
    }).not.toThrow()
    expect(() => {
      assertEditLabels({ columns: [column] })
    }).not.toThrow()
  })
})
describe('date range editing', () => {
  it('selects the Start input on keyboard, click and affordance entry', () => {
    for (const event of [
      entry,
      { type: 'f2-key', ...pos },
      { type: 'click-active-cell', wasActive: true, ...pos },
      { type: 'click-affordance', ...pos },
    ] as const) {
      const result = step(idleEditSession, event)
      expect(result.state).toMatchObject({
        kind: 'dateRange',
        previous: { start },
        draft: { start },
        startText: complete,
        endText: '',
        focused: true,
      })
      expect(result.effects).toEqual([
        ...(event.type === 'click-affordance'
          ? [{ kind: 'move-active', ...pos }]
          : []),
        { kind: 'reveal', ...pos },
        { kind: 'focus-editor', selectAll: true },
      ])
    }
    for (const event of [
      { type: 'printable-key', input: { key: '2' }, ...pos },
      { type: 'click-active-cell', wasActive: false, ...pos },
    ] as const) {
      expect(step(idleEditSession, event)).toEqual({
        state: idleEditSession,
        effects: [],
      })
    }
    for (const changes of [
      { cellStatus: () => 'pending' as const },
      { canEdit: () => false },
      { getRow: () => undefined },
    ]) {
      expect(step(idleEditSession, entry, changes).state).toBe(idleEditSession)
    }
  })
  it('keeps picks local until Enter on End and elides equal civil dates', () => {
    const pressed = step(idleEditSession, { type: 'click-affordance', ...pos })
    expect(step(pressed.state, input(complete, last, true)).effects).toEqual([
      commit,
      { kind: 'focus-table', origin: 'pointer' },
    ])
    const first = step(opened, input(last, ''))
    expect(first.effects).toEqual([])
    expect(first.state).toMatchObject({ draft: { start: end } })
    expect(step(first.state, input(complete, last, true))).toEqual({
      state: idleEditSession,
      effects: [commit, focus],
    })
    expect(step(first.state, input(complete, '', true)).effects).toEqual([
      focus,
    ])
    expect(step(dirty, enter).effects).toEqual([commit, focus])
    expect(step(dirty, { ...enter, composing: true }).state).toBe(dirty)
    expect(
      step(dirty, { type: 'escape', input: { key: 'Escape', keyCode: 229 } })
        .state,
    ).toBe(dirty)
  })
  it('validates syntax and order before field rules, retaining invalid text even on an End pick', () => {
    const validate = vi.fn(() => 'Rule')
    const changes = {
      columns: [{ ...column, edit: { ...column.edit, validate } }],
    }
    expect(
      step(opened, input('2023-02-29', last, true), changes).state,
    ).toMatchObject({ startText: '2023-02-29', error: 'Invalid' })
    expect(
      step(opened, input(last, complete, true), changes).state,
    ).toMatchObject({ draft: { start: end, end: start }, error: 'Order' })
    expect(validate).not.toHaveBeenCalled()
    expect(
      step(opened, input(complete, last, true), changes).state,
    ).toMatchObject({ error: 'Rule' })
    expect(validate).toHaveBeenCalledWith({ start, end })
  })
  it('allows either endpoint alone, clearing both and suppressing a disallowed clear', () => {
    const onlyEnd = step(opened, input('', last)).state
    expect(step(onlyEnd, enter).effects).toMatchObject([
      { kind: 'commit', commit: { value: { start: undefined, end } } },
      focus,
    ])
    const clear = { type: 'clear' } as const
    expect(
      step(dirty, clear, {
        columns: [{ ...column, edit: { ...column.edit, allowClear: false } }],
      }).state,
    ).toBe(dirty)
    const blank = step(dirty, clear)
    expect(blank.effects).toEqual([])
    expect(blank.state).toMatchObject({
      startText: '',
      endText: '',
      error: undefined,
    })
    expect(step(blank.state, enter).effects).toMatchObject([
      {
        kind: 'commit',
        commit: { value: { start: undefined, end: undefined } },
      },
      focus,
    ])
  })
  it('moves in either direction on boundary Tab and honors pointer focus', () => {
    for (const shiftKey of [true, false]) {
      const target = { rowIndex: 0, columnIndex: shiftKey ? 0 : 2 }
      expect(step(dirty, { type: 'tab', shiftKey }).effects).toEqual([
        commit,
        { kind: 'move-active', ...target },
        { kind: 'reveal', ...target },
        focus,
      ])
    }
    expect(step(dirty, inside).effects).toEqual([
      commit,
      { kind: 'move-active', rowIndex: 0, columnIndex: 2 },
      { kind: 'focus-table', origin: 'pointer' },
    ])
    expect(step(dirty, outside).effects).toEqual([commit])
    expect(step(dirty, { type: 'escape' })).toEqual({
      state: idleEditSession,
      effects: [focus],
    })
  })
  it('blocks incomplete exits and waits for reentry after an outside press', () => {
    for (const event of [
      enter,
      inside,
      { type: 'tab', shiftKey: true },
      { type: 'tab', shiftKey: false },
    ] as const) {
      const result = step(partial, event)
      expect(result.state).toMatchObject({
        status: 'editing',
        endText: '2024-',
        error: 'Invalid',
        focused: true,
      })
      expect(result.effects).toEqual([
        ...(event.type === 'pointer-down-cell'
          ? [{ kind: 'reveal', ...pos }]
          : []),
        { kind: 'focus-editor', selectAll: false },
      ])
    }
    const away = step(partial, outside)
    expect(away.effects).toEqual([])
    expect(away.state).toMatchObject({ focused: false, error: 'Invalid' })
    expect(step(away.state, { type: 'reenter-grid' }).effects).toEqual([
      { kind: 'reveal', ...pos },
      { kind: 'focus-editor', selectAll: false },
    ])
    expect(step(partial, { type: 'escape' })).toEqual({
      state: idleEditSession,
      effects: [focus],
    })
  })
  it('adopts clean changes, tracks moved rows and protects partially typed text on conflict', () => {
    const sync = { type: 'sync' } as const
    const changes: Partial<GridEditSnapshot<Row>> = {
      columns: [other, column],
      rowCount: 2,
      loadedRowIndices: [1],
      getRow: (index) =>
        index === 1
          ? {
              kind: 'item',
              id: 'item',
              row: { end },
              depth: 0,
              expanded: false,
              expandable: false,
            }
          : undefined,
    }
    expect(step(opened, sync, changes).state).toMatchObject({
      startText: '',
      endText: last,
      draft: { end },
      previous: { end },
      underlyingChanged: false,
    })
    const moved = step(partial, sync, changes)
    expect(moved.state).toMatchObject({
      startText: complete,
      endText: '2024-',
      previous: { start },
      error: 'Invalid',
      underlyingChanged: true,
    })
    expect(moved.effects).toEqual([
      { kind: 'move-active', rowIndex: 1, columnIndex: 2 },
    ])
    expect(
      step(moved.state, input(complete, last, true), changes).effects,
    ).toEqual([commit, focus])
  })
  it('announces partial drafts even when valid endpoints still equal the baseline', () => {
    for (const changes of [
      { enabled: false },
      { canEdit: () => false },
      { columns: [other] },
      { columns: [{ ...column, edit: undefined }] },
      { getRow: () => undefined },
      { rowCount: 0 },
    ]) {
      const result = step(partial, { type: 'sync' }, changes)
      expect(result.state).toBe(idleEditSession)
      expect(result.effects.at(0)).toEqual(discard)
      expect(result.effects.at(-1)).toEqual(focus)
      expect(result.effects.some((e) => e.kind === 'commit')).toBe(false)
    }
    expect(step(partial, { type: 'sync' }, { rowCount: 0 }).effects).toEqual([
      discard,
      { kind: 'move-active', rowIndex: -1, columnIndex: 1 },
      focus,
    ])
    const reset = { type: 'result-change' } as const
    expect(step(opened, reset).effects).toEqual([focus])
    expect(step(partial, reset).effects).toEqual([discard, focus])
    expect(step(step(partial, outside).state, reset).effects).toEqual([discard])
  })
})
