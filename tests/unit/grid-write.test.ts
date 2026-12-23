import { describe, expect, it } from 'vitest'
import {
  clearValue,
  write,
  type Proposal,
  type WriteSnapshot,
} from '../../packages/grid/src/write'
import type {
  GridColumn,
  GridColumnEdit,
  GridPerson,
} from '../../packages/grid/src/types'

const person: GridPerson = { memberId: 'a', name: 'Alice' }
const other: GridPerson = { memberId: 'b', name: 'Bob' }
const start = { year: 2024, month: 2, day: 29 }
const end = { year: 2024, month: 3, day: 1 }
const options = {
  kind: 'options',
  choices: [
    { id: 'a', label: 'Alpha', hue: 'gray' },
    { id: 'b', label: 'Beta', hue: 'gray' },
    { id: 'c', label: 'Gamma', hue: 'gray', disabled: true },
  ],
} as const
const people = {
  kind: 'person',
  search: () => Promise.resolve([person, other]),
  resolve: () => Promise.resolve(new Map([[person.name, person]])),
} as const

function column(id: string, edit?: GridColumnEdit<string>): GridColumn<string> {
  return {
    id,
    header: id,
    width: 160,
    minWidth: 80,
    maxWidth: 240,
    cell: () => ({ kind: 'empty' }),
    edit,
  }
}

const text = { kind: 'text', value: (row: string) => row } as const
const columns = [
  column('text', {
    ...text,
    maxLength: 4,
    validate: (value: string) => (value === '?' ? 'Unknown' : undefined),
  }),
  column('option', { ...options, value: () => 'a' }),
  column('tags', { ...options, multiple: true, value: () => ['a', 'c'] }),
  column('person', { ...people, value: () => person }),
  column('team', { ...people, multiple: true, value: () => [person] }),
  column('dates', { kind: 'dateRange', value: () => ({ start }) }),
  column('system'),
  column('locked', text),
  column('pending', text),
]
const source: WriteSnapshot<string> = {
  enabled: true,
  columns,
  getRow: (index) =>
    index === 0
      ? {
          kind: 'item',
          id: 'r',
          row: 'old',
          depth: 0,
          expandable: false,
          expanded: false,
        }
      : undefined,
  canEdit: (_, id) => id !== 'locked',
  cellStatus: (_, id) => (id === 'pending' ? 'pending' : undefined),
}

function proposal(columnIndex: number, value: Proposal['value']): Proposal {
  return { rowIndex: 0, columnIndex, value }
}

describe('grid writes', () => {
  it('reports failed cells in order and includes each changed cell once', () => {
    expect(
      write(source, [
        proposal(7, 'new'),
        proposal(8, 'new'),
        proposal(9, 'new'),
        proposal(1, '?'),
        proposal(2, 'b'),
        proposal(2, 'b'),
        proposal(3, ['a', 'c']),
        proposal(4, undefined),
        proposal(0, 'new'),
        proposal(10, 'new'),
        { ...proposal(1, 'new'), rowIndex: 1 },
      ]),
    ).toEqual({
      cells: [
        {
          kind: 'options-single',
          rowId: 'r',
          columnId: 'option',
          previous: 'a',
          value: 'b',
        },
      ],
      skipped: [
        { rowId: 'r', columnId: 'system', reason: 'read-only' },
        { rowId: 'r', columnId: 'locked', reason: 'read-only' },
        { rowId: 'r', columnId: 'pending', reason: 'pending' },
        { rowId: 'r', columnId: 'text', reason: 'invalid', message: 'Unknown' },
        { rowId: 'r', columnId: 'person', reason: 'invalid' },
      ],
    })
  })

  it('keeps the order of values and allows removing but never adding a disabled choice', () => {
    expect(
      write(source, [
        proposal(1, 'four'),
        proposal(2, 'b'),
        proposal(3, ['c', 'b']),
        proposal(4, other),
        proposal(5, [other, person]),
        proposal(6, { start, end }),
      ]),
    ).toEqual({
      cells: [
        {
          kind: 'text',
          rowId: 'r',
          columnId: 'text',
          previous: 'old',
          value: 'four',
        },
        {
          kind: 'options-single',
          rowId: 'r',
          columnId: 'option',
          previous: 'a',
          value: 'b',
        },
        {
          kind: 'options-multiple',
          rowId: 'r',
          columnId: 'tags',
          previous: ['a', 'c'],
          value: ['c', 'b'],
        },
        {
          kind: 'person-single',
          rowId: 'r',
          columnId: 'person',
          previous: person,
          value: other,
        },
        {
          kind: 'person-multiple',
          rowId: 'r',
          columnId: 'team',
          previous: [person],
          value: [other, person],
        },
        {
          kind: 'dateRange',
          rowId: 'r',
          columnId: 'dates',
          previous: { start },
          value: { start, end },
        },
      ],
      skipped: [],
    })
    expect(write(source, [proposal(3, ['a'])]).cells).toHaveLength(1)
    expect(
      write(
        {
          ...source,
          columns: [
            column('tags', { ...options, multiple: true, value: () => ['a'] }),
          ],
        },
        [proposal(1, ['a', 'c'])],
      ).skipped,
    ).toEqual([{ rowId: 'r', columnId: 'tags', reason: 'invalid' }])
  })

  it('skips equal values by date, ordered ids and member id', () => {
    const renamed = { ...person, name: 'Ally' }
    expect(
      write(source, [
        proposal(1, 'old'),
        proposal(2, 'a'),
        proposal(3, ['a', 'c']),
        proposal(4, renamed),
        proposal(5, [renamed]),
        proposal(6, { start: { ...start } }),
      ]),
    ).toEqual({ cells: [], skipped: [] })
  })

  it('rejects long text, invalid dates, duplicate ids and unavailable choices', () => {
    for (const item of [
      proposal(1, 'longer'),
      proposal(2, 'c'),
      proposal(2, 'missing'),
      proposal(3, ['a', 'b', 'b']),
      proposal(3, ['a', 'missing']),
      proposal(4, 'Alice'),
      proposal(5, [person, { ...person, name: 'New' }]),
      proposal(6, { start: end, end: start }),
      proposal(6, { end: { ...start, day: 30 } }),
    ]) {
      expect(write(source, [item])).toEqual({
        cells: [],
        skipped: [
          {
            rowId: 'r',
            columnId: columns.at(item.columnIndex - 1)?.id,
            reason: 'invalid',
          },
        ],
      })
    }
  })

  it('uses each editor’s empty value and clear policy', () => {
    const clears = columns
      .slice(0, 6)
      .map(({ edit }, i) => proposal(i + 1, clearValue(edit)))
    expect(clears.map((item) => item.value)).toEqual([
      '',
      null,
      [],
      null,
      [],
      {},
    ])
    const defaults = write(source, clears)
    expect(defaults.cells.map((item) => item.columnId)).toEqual([
      'text',
      'dates',
    ])
    expect(defaults.skipped.map((item) => item.columnId)).toEqual([
      'option',
      'tags',
      'person',
      'team',
    ])
    const explicit = columns.map(({ id, edit }) =>
      column(
        id,
        edit && edit.kind !== 'text'
          ? { ...edit, allowClear: edit.kind !== 'dateRange' }
          : edit,
      ),
    )
    const result = write({ ...source, columns: explicit }, clears)
    expect(result.cells.map((item) => item.value)).toEqual([
      '',
      null,
      [],
      null,
      [],
    ])
    expect(result.skipped).toEqual([
      { rowId: 'r', columnId: 'dates', reason: 'invalid' },
    ])
  })
})

it('takes only a start in a column with one date', () => {
  const day = (allowClear: boolean): WriteSnapshot<string> => ({
    ...source,
    columns: [
      column('day', {
        kind: 'dateRange',
        single: true,
        allowClear,
        value: () => ({ start: end }),
      }),
    ],
  })
  const invalid = {
    cells: [],
    skipped: [{ rowId: 'r', columnId: 'day', reason: 'invalid' }],
  }
  expect(write(day(true), [proposal(1, { start })]).cells).toHaveLength(1)
  expect(write(day(true), [proposal(1, { start, end })])).toEqual(invalid)
  expect(write(day(true), [proposal(1, { end })])).toEqual(invalid)
  expect(write(day(true), [proposal(1, {})]).cells).toHaveLength(1)
  expect(write(day(false), [proposal(1, {})])).toEqual(invalid)
})
