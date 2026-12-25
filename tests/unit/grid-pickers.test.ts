import { describe, expect, it } from 'vitest'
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
  GridColumnEdit,
  GridOptionChoice,
  GridPerson,
} from '../../packages/grid/src/types'

const a: GridPerson = { memberId: 'a', name: 'A' }
const b: GridPerson = { memberId: 'b', name: 'B', agent: true }
const choices: readonly GridOptionChoice[] = [
  { id: 'a', label: 'A', hue: 'gray' },
  { id: 'b', label: 'B', hue: 'blue' },
  { id: 'c', label: 'C', hue: 'red', disabled: true },
]
const search = () => Promise.resolve([a, b])
const options = { kind: 'options', choices, allowClear: true } as const
const person = {
  kind: 'person',
  search,
  resolve: () =>
    Promise.resolve(
      new Map([
        [a.name, a],
        [b.name, b],
      ]),
    ),
  allowClear: true,
} as const
const required = (value: readonly unknown[]) =>
  value.length === 0 ? 'Required' : undefined
type Item = readonly GridPerson[]
const editors: readonly GridColumnEdit<Item>[] = [
  { ...options, value: (row) => row.at(0)?.memberId ?? null },
  {
    ...options,
    multiple: true,
    value: (row) => row.map((item) => item.memberId),
    validate: required,
  },
  { ...person, value: (row) => row.at(0) ?? null },
  { ...person, multiple: true, value: (row) => row, validate: required },
]
const columns = editors.map((edit, index): GridColumn<Item> => ({
  id: String(index),
  header: 'Field',
  width: 160,
  minWidth: 100,
  maxWidth: 300,
  cell: () => ({ kind: 'empty' }),
  edit,
}))
function snapshot(row: Item = [a], rowIndex = 0): GridEditSnapshot<Item> {
  return {
    enabled: true,
    rowCount: rowIndex + 1,
    columnCount: columns.length + 1,
    columns,
    loadedRowIndices: [rowIndex],
    getRow: (index) =>
      index === rowIndex
        ? {
            kind: 'item',
            row,
            id: 'item',
            depth: 0,
            expanded: false,
            expandable: false,
          }
        : undefined,
    cellStatus: () => undefined,
    canEdit: () => true,
  }
}
function step(state: EditSession, event: EditEvent, grid = snapshot()) {
  return reduceEditSession(state, event, grid)
}
function start(columnIndex: number, grid = snapshot()) {
  return step(
    idleEditSession,
    { type: 'enter-key', rowIndex: 0, columnIndex },
    grid,
  ).state
}
const focus = { kind: 'focus-table', origin: 'keyboard' }
const discard = { kind: 'announce-discarded', header: 'Field' }
const outside = { type: 'pointer-down-outside' } as const
const inside = {
  type: 'pointer-down-cell',
  rowIndex: 0,
  columnIndex: 1,
} as const
const escape = { type: 'escape' } as const
const clear = { type: 'clear' } as const
const sync = { type: 'sync' } as const
const enter = {
  type: 'enter',
  input: { key: 'Enter' },
  composing: false,
} as const

describe('picker labels', () => {
  const labels = {
    filterPlaceholder: 'Filter',
    emptyResultsText: 'Empty',
    clearLabel: 'Clear',
    removeLabel: (name: string) => name,
  }
  const people = {
    ...labels,
    searchingText: 'Searching',
    searchErrorText: 'Failed',
  }
  const grid = { columns, onCommit: () => undefined }
  it('requires the label group for each editable picker kind', () => {
    expect(() => {
      assertEditLabels(grid)
    }).toThrow('GRID_EDIT_LABELS')
    expect(() => {
      assertEditLabels({ ...grid, editLabels: { options: labels } })
    }).toThrow('GRID_EDIT_LABELS')
    expect(() => {
      assertEditLabels({ ...grid, editLabels: { person: people } })
    }).toThrow('GRID_EDIT_LABELS')
    expect(() => {
      assertEditLabels({
        ...grid,
        editLabels: { options: labels, person: people },
      })
    }).not.toThrow()
    expect(() => {
      assertEditLabels({ columns })
    }).not.toThrow()
    expect(() => {
      assertEditLabels({
        ...grid,
        columns: columns.slice(0, 2),
        editLabels: { options: labels },
      })
    }).not.toThrow()
    expect(() => {
      assertEditLabels({
        ...grid,
        columns: columns.slice(2),
        editLabels: { person: people },
      })
    }).not.toThrow()
  })
})

for (const { single, multiple, first, second, pick, same } of [
  {
    single: 1,
    multiple: 2,
    first: 'a',
    second: 'b',
    pick: { type: 'pick-option', id: 'b' },
    same: { type: 'pick-option', id: 'a' },
  },
  {
    single: 3,
    multiple: 4,
    first: a,
    second: b,
    pick: { type: 'pick-person', person: b },
    same: { type: 'pick-person', person: { ...a, name: 'Updated' } },
  },
] as const) {
  const kind = single === 1 ? 'options' : 'person'
  describe(kind, () => {
    for (const columnIndex of [single, multiple]) {
      it(
        'reveals and focuses column ' +
          String(columnIndex) +
          ' without replacing its value',
        () => {
          const target = { rowIndex: 0, columnIndex }
          for (const event of [
            { type: 'f2-key', ...target },
            { type: 'enter-key', ...target },
            { type: 'click-active-cell', ...target, wasActive: true },
            { type: 'printable-key', ...target, input: { key: 'B' } },
          ] as const) {
            const opened = step(idleEditSession, event)
            const value = columnIndex === single ? first : [first]
            expect(opened.state).toMatchObject({
              kind: kind + (columnIndex === single ? '-single' : '-multiple'),
              query: event.type === 'printable-key' ? 'B' : '',
              draft: value,
              previous: value,
            })
            expect(opened.effects).toEqual([
              { kind: 'reveal', ...target },
              { kind: 'focus-editor', selectAll: false },
            ])
            expect(
              step(opened.state, { type: 'query', query: 'AB' }).state,
            ).toMatchObject({ query: 'AB', draft: value })
            expect(
              step(idleEditSession, event, {
                ...snapshot(),
                cellStatus: () => 'pending',
              }).state,
            ).toBe(idleEditSession)
          }
          expect(
            step(idleEditSession, {
              type: 'click-active-cell',
              ...target,
              wasActive: false,
            }).state,
          ).toBe(idleEditSession)
        },
      )
    }
    it('commits a single pick or clear immediately and ignores metadata changes', () => {
      const state = start(single)
      for (const event of [pick, clear]) {
        expect(step(state, event)).toEqual({
          state: idleEditSession,
          effects: [
            {
              kind: 'commit',
              commit: {
                kind: kind + '-single',
                rowId: 'item',
                columnId: String(single - 1),
                previous: first,
                value: event.type === 'clear' ? null : second,
              },
            },
            focus,
          ],
        })
      }
      for (const event of [same, escape, enter]) {
        expect(step(state, event)).toEqual({
          state: idleEditSession,
          effects: [focus],
        })
      }
    })
    it('returns quietly after a pointer entry, even on keyboard exit', () => {
      const press = (columnIndex: number) =>
        step(idleEditSession, {
          type: 'click-affordance',
          rowIndex: 0,
          columnIndex,
        }).state
      const quiet = { kind: 'focus-table', origin: 'pointer' }
      for (const event of [pick, clear])
        expect(step(press(single), event).effects.at(-1)).toEqual(quiet)
      const changed = step(press(multiple), pick).state
      for (const event of [enter, escape])
        expect(step(changed, event).effects.at(-1)).toEqual(quiet)
      const invalid = step(press(multiple), clear).state
      expect(step(invalid, escape).effects).toEqual([discard, quiet])
    })
    const opened = start(multiple)
    const toggled = step(opened, pick)
    const commit = {
      kind: 'commit',
      commit: {
        kind: kind + '-multiple',
        rowId: 'item',
        columnId: String(multiple - 1),
        previous: [first],
        value: [first, second],
      },
    }
    it('keeps toggles local until closing and preserves order', () => {
      expect(toggled.effects).toEqual([])
      expect(toggled.state).toMatchObject({
        draft: [first, second],
        previous: [first],
      })
      for (const event of [escape, enter]) {
        expect(step(toggled.state, event)).toEqual({
          state: idleEditSession,
          effects: [commit, focus],
        })
      }
      expect(step(toggled.state, outside)).toEqual({
        state: idleEditSession,
        effects: [commit],
      })
      expect(step(toggled.state, inside)).toEqual({
        state: idleEditSession,
        effects: [
          commit,
          { kind: 'move-active', rowIndex: 0, columnIndex: 1 },
          { kind: 'focus-table', origin: 'pointer' },
        ],
      })
      const both = start(multiple, snapshot([a, b]))
      const removed = step(both, same).state
      expect(removed).toMatchObject({ draft: [second] })
      const reordered = step(removed, same).state
      expect(step(reordered, escape).effects).toMatchObject([
        {
          kind: 'commit',
          commit: {
            previous: [first, second],
            value: [
              second,
              same.type === 'pick-person' ? same.person : same.id,
            ],
          },
        },
        focus,
      ])
      const restored = step(step(opened, same).state, same).state
      expect(step(restored, escape).effects).toEqual([focus])
    })
    it('clamps Tab movement and commits before moving in either direction', () => {
      for (const shiftKey of [true, false]) {
        const target = {
          rowIndex: 0,
          columnIndex: shiftKey
            ? multiple - 1
            : Math.min(multiple + 1, columns.length),
        }
        expect(step(toggled.state, { type: 'tab', shiftKey })).toEqual({
          state: idleEditSession,
          effects: [
            commit,
            { kind: 'move-active', ...target },
            { kind: 'reveal', ...target },
            focus,
          ],
        })
      }
    })
    it('validates immediately and honors the outside focus until reentry', () => {
      const invalid = step(toggled.state, clear)
      expect(invalid.state).toMatchObject({ draft: [], error: 'Required' })
      expect(invalid.effects).toEqual([])
      for (const event of [
        enter,
        { type: 'tab', shiftKey: false },
        { type: 'tab', shiftKey: true },
        inside,
      ] as const) {
        const result = step(invalid.state, event)
        expect(result.state).toMatchObject({
          status: 'editing',
          focused: true,
          error: 'Required',
        })
        expect(result.effects).toEqual([
          ...(event.type === 'pointer-down-cell'
            ? [{ kind: 'reveal', rowIndex: 0, columnIndex: multiple }]
            : []),
          { kind: 'focus-editor', selectAll: false },
        ])
      }
      const away = step(invalid.state, outside)
      expect(away.state).toMatchObject({ focused: false, error: 'Required' })
      expect(away.effects).toEqual([])
      expect(step(away.state, { type: 'reenter-grid' }).effects).toEqual([
        { kind: 'reveal', rowIndex: 0, columnIndex: multiple },
        { kind: 'focus-editor', selectAll: false },
      ])
      expect(step(away.state, { type: 'result-change' }).effects).toEqual([
        discard,
      ])
      expect(
        step(invalid.state, { type: 'escape', composing: true }).state,
      ).toBe(invalid.state)
      expect(step(invalid.state, escape)).toEqual({
        state: idleEditSession,
        effects: [discard, focus],
      })
      expect(step(invalid.state, pick).state).toMatchObject({
        error: undefined,
        draft: [second],
      })
    })
    it('adopts clean changes and preserves the original baseline for a dirty draft', () => {
      expect(step(opened, sync, snapshot([{ ...a, name: 'New' }])).state).toBe(
        opened,
      )
      expect(step(opened, sync, snapshot([])).state).toMatchObject({
        draft: [],
        previous: [],
        error: 'Required',
        underlyingChanged: false,
      })
      const conflicted = step(toggled.state, sync, snapshot([b]))
      expect(conflicted.state).toMatchObject({
        draft: [first, second],
        previous: [first],
        underlyingChanged: true,
      })
      expect(step(conflicted.state, enter).effects).toEqual([commit, focus])
    })
    it('tracks row and column moves and discards on loss of access, row, column or result', () => {
      const moved = step(toggled.state, sync, {
        ...snapshot([a], 1),
        columns: columns.slice(1),
      })
      expect(moved.state).toMatchObject({
        rowIndex: 1,
        columnIndex: multiple - 1,
        draft: [first, second],
      })
      expect(moved.effects).toEqual([
        { kind: 'move-active', rowIndex: 1, columnIndex: multiple - 1 },
      ])
      for (const grid of [
        { ...snapshot(), canEdit: () => false },
        { ...snapshot(), columns: [] },
        {
          ...snapshot(),
          columns: columns.map((column) => ({ ...column, edit: undefined })),
        },
        { ...snapshot(), getRow: () => undefined },
        { ...snapshot(), rowCount: 0 },
      ]) {
        const result = step(toggled.state, sync, grid)
        expect(result.state).toBe(idleEditSession)
        expect(result.effects).toEqual([
          discard,
          ...(grid.rowCount === 0
            ? [{ kind: 'move-active', rowIndex: -1, columnIndex: multiple }]
            : grid.getRow(0) === undefined
              ? [{ kind: 'move-active', rowIndex: 0, columnIndex: multiple }]
              : []),
          focus,
        ])
      }
      expect(step(toggled.state, { type: 'result-change' })).toEqual({
        state: idleEditSession,
        effects: [discard, focus],
      })
      expect(step(opened, { type: 'result-change' }).effects).toEqual([focus])
    })
  })
}
it('ignores unavailable options and disallowed clears', () => {
  for (const columnIndex of [1, 2]) {
    const state = start(columnIndex)
    for (const id of ['c', 'missing'])
      expect(step(state, { type: 'pick-option', id })).toEqual({
        state,
        effects: [],
      })
  }
  const grid = {
    ...snapshot(),
    columns: columns.map((column) => ({
      ...column,
      edit: { ...options, allowClear: false, value: () => 'a' },
    })),
  }
  expect(step(start(1, grid), clear, grid)).toEqual({
    state: start(1, grid),
    effects: [],
  })
})

it('removes a disabled choice that was picked earlier but never adds it back', () => {
  const c: GridPerson = { memberId: 'c', name: 'C' }
  const opened = start(2, snapshot([a, c]))
  const remove = { type: 'pick-option', id: 'c' } as const
  const removed = step(opened, remove, snapshot([a, c])).state
  expect(removed).toMatchObject({ draft: ['a'], previous: ['a', 'c'] })
  expect(step(removed, remove, snapshot([a, c])).state).toBe(removed)
})
