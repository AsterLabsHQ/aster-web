import { describe, expect, it } from 'vitest'
import {
  clearCells,
  fillRange,
  fillCells,
  pasteWindow,
  sameSelection,
} from '../../packages/grid/src/bulk'
import { copyCells } from '../../packages/grid/src/clipboard'
import {
  corner,
  extendRange,
  moveRange,
  rangeBand,
  rangeEdges,
  resolveCursor,
  type CellRange,
  resolveRange,
  type RangeSource,
} from '../../packages/grid/src/range'
import type { DisplayRow, GridColumn } from '../../packages/grid/src/types'

function column(id: string): GridColumn<number> {
  return {
    id,
    header: id,
    width: 100,
    minWidth: 80,
    maxWidth: 120,
    cell: (row) => ({ kind: 'text', text: id + String(row) }),
  }
}

const columns = ['A', 'B', 'C', 'D', 'E'].map(column)
const group = {
  kind: 'group',
  label: 'Group',
  count: 1,
  countLabel: 'One',
  collapsed: false,
} as const
function item(row: number): DisplayRow<number> {
  return {
    kind: 'item',
    id: String(row),
    row,
    depth: 0,
    expandable: false,
    expanded: false,
  }
}
function source(
  groups: number[] = [],
  holes: number[] = [],
): RangeSource<number> {
  return {
    columns,
    rowCount: 2000,
    resultKey: 'result',
    getRow(row) {
      if (row < 0 || row >= 2000) throw Error('Outside result')
      if (holes.includes(row)) return
      return groups.includes(row)
        ? { ...group, id: 'g' + String(row) }
        : item(row)
    },
  }
}
const cell = (row: number, column: number) => ({ row, column })
function edges(
  input: RangeSource<number>,
  range: CellRange | undefined,
  target: ReturnType<typeof cell>,
) {
  return rangeEdges(rangeBand(input, range, target.row), target.column)
}
const grid = source()
const anchor = cell(900, 3)

function copyRow(fields: GridColumn<number>[]) {
  const input = { ...grid, columns: fields }
  const first = cell(0, 1)
  return copyCells(
    input,
    first,
    extendRange(input, first, cell(0, fields.length)),
  )
}

describe('clipboard documents', () => {
  it('copies a single cell without the row header or a trailing line break', () => {
    expect(copyCells(grid, anchor, undefined)).toEqual({
      count: 1,
      text: 'C900',
      html: '<table><tr><td>C900</td></tr></table>',
      json: JSON.stringify({
        version: 1,
        columns: ['text'],
        rows: [[{ text: 'C900' }]],
      }),
    })
  })

  it('orders reversed ranges by display position, skips groups and rejects gaps', () => {
    const grouped = { ...source([1, 2]), columns: columns.toReversed() }
    const start = cell(3, 4)
    const range = extendRange(grouped, start, cell(0, 3))
    const result = copyCells(grouped, start, range)
    expect(result?.count).toBe(4)
    expect(result?.text).toBe('C0\tB0\r\nC3\tB3')
    expect(result?.html).toBe(
      '<table><tr><td>C0</td><td>B0</td></tr><tr><td>C3</td><td>B3</td></tr></table>',
    )
    expect(result?.json).toBe(
      JSON.stringify({
        version: 1,
        columns: ['text', 'text'],
        rows: [
          [{ text: 'C0' }, { text: 'B0' }],
          [{ text: 'C3' }, { text: 'B3' }],
        ],
      }),
    )
    expect(copyCells(source([], [1]), start, range)).toBeUndefined()
  })

  it('quotes tabs, quotes, CR, LF and CRLF separately and escapes HTML exactly once', () => {
    const values = ['a\tb', '"', 'a\rb', 'a\nb', 'a\r\nb', "<b>&amp;'</b>", '']
    const result = copyRow(
      values.map((text, i) => ({ ...column(String(i)), copyText: () => text })),
    )
    expect(result?.text).toBe(
      '"a\tb"\t""""\t"a\rb"\t"a\nb"\t"a\r\nb"\t<b>&amp;\'</b>\t',
    )
    expect(result?.html).toBe(
      '<table><tr><td>a\tb</td><td>&quot;</td><td>a\rb</td><td>a\nb</td><td>a\r\nb</td><td>&lt;b&gt;&amp;amp;&#39;&lt;/b&gt;</td><td></td></tr></table>',
    )
    expect(result?.json).toBe(
      JSON.stringify({
        version: 1,
        columns: values.map(() => 'text'),
        rows: [values.map((text) => ({ text }))],
      }),
    )
  })

  const people = [
    { memberId: '1', name: 'Alice', src: 'avatar' },
    { memberId: '2', name: 'Bo', agent: true },
  ] as const
  const choices = [
    { id: 'a', label: 'First', hue: 'blue' },
    { id: 'b', label: 'Second', hue: 'gray' },
  ] as const
  const overflow = { overflowLabel: String, overflowText: String }

  it('uses the full display text of every kind without exposing read-only ids', () => {
    const result = copyRow([
      {
        ...column('A'),
        cell: () => ({
          kind: 'link',
          text: 'Open',
          onOpen: () => {
            throw Error('Opened')
          },
        }),
      },
      { ...column('B'), cell: () => ({ kind: 'date', text: 'Today' }) },
      {
        ...column('C'),
        cell: () => ({ kind: 'options', options: choices, ...overflow }),
      },
      { ...column('D'), cell: () => ({ kind: 'person', ...people[0] }) },
      {
        ...column('E'),
        cell: () => ({ kind: 'people', people, label: 'Both', ...overflow }),
      },
      {
        ...column('F'),
        cell: () => ({
          kind: 'node',
          name: 'Step',
          state: 'Done',
          hue: 'gray',
        }),
      },
      {
        ...column('G'),
        cell: () => ({ kind: 'risk', text: 'Late', tone: 'warning' }),
      },
      { ...column('H'), cell: () => ({ kind: 'empty' }) },
    ])
    const text = [
      'Open',
      'Today',
      'First, Second',
      'Alice',
      'Alice, Bo',
      'Step Done',
      'Late',
      '',
    ]
    expect(result?.text).toBe(text.join('\t'))
    expect(result?.json).toBe(
      JSON.stringify({
        version: 1,
        columns: text.map(() => 'text'),
        rows: [text.map((value) => ({ text: value }))],
      }),
    )
  })

  it('keeps typed values apart from external text and omits avatar URLs', () => {
    const search = () => Promise.resolve(people)
    const resolve = () =>
      Promise.resolve(new Map(people.map((p) => [p.name, p])))
    const dates = { start: { year: 2026, month: 12, day: 1 } }
    const result = copyRow([
      {
        ...column('A'),
        copyText: () => '',
        edit: { kind: 'text', value: () => 'Raw' },
      },
      { ...column('B'), edit: { kind: 'options', choices, value: () => 'a' } },
      {
        ...column('C'),
        edit: {
          kind: 'options',
          choices,
          multiple: true,
          value: () => ['b', 'a'],
        },
      },
      {
        ...column('D'),
        edit: { kind: 'person', search, resolve, value: () => people[0] },
      },
      {
        ...column('E'),
        edit: {
          kind: 'person',
          search,
          resolve,
          multiple: true,
          value: () => people,
        },
      },
      { ...column('F'), edit: { kind: 'dateRange', value: () => dates } },
      {
        ...column('G'),
        edit: { kind: 'person', search, resolve, value: () => null },
      },
      { ...column('H'), edit: { kind: 'options', choices, value: () => null } },
    ])
    expect(result?.text).toBe('\tB0\tC0\tD0\tE0\tF0\tG0\tH0')
    expect(result?.json).toBe(
      JSON.stringify({
        version: 1,
        columns: [
          'text',
          'options-single',
          'options-multiple',
          'person-single',
          'person-multiple',
          'dateRange',
          'person-single',
          'options-single',
        ],
        rows: [
          [
            { text: '', value: 'Raw' },
            { text: 'B0', value: 'a' },
            { text: 'C0', value: ['b', 'a'] },
            { text: 'D0', value: { memberId: '1', name: 'Alice' } },
            {
              text: 'E0',
              value: [{ memberId: '1', name: 'Alice' }, people[1]],
            },
            { text: 'F0', value: dates },
            { text: 'G0', value: null },
            { text: 'H0', value: null },
          ],
        ],
      }),
    )
  })
})

describe('range extension', () => {
  it('relocates both corners as a pair after rows and columns move', () => {
    const start = cell(903, 4)
    const cursor = { ...start, identity: corner(grid, start) }
    const far = corner(grid, cell(905, 5))
    const moved = {
      ...grid,
      columns: columns.toReversed(),
      getRow: (row: number) => item(1800 - row),
    }
    const next = resolveCursor(moved, cursor, false)
    expect(next).toEqual({ row: 897, column: 2, identity: cursor.identity })
    expect(next && resolveRange(moved, next, far)).toEqual(
      extendRange(moved, cell(897, 2), cell(895, 1)),
    )
    expect(resolveCursor(moved, cursor, true)).toBeUndefined()
    expect(resolveCursor(moved, { ...cursor, row: 897 }, true)).toEqual(next)
  })

  it('rejects a missing anchor, even when a group reuses its id', () => {
    const cursor = { ...anchor, identity: corner(grid, anchor) }
    expect(resolveCursor(grid, anchor, false)).toBeUndefined()
    for (const next of [
      source([], [900]),
      { ...grid, rowCount: 900 },
      { ...grid, columns: columns.slice(0, 2) },
      { ...grid, resultKey: 'other' },
      { ...grid, getRow: () => ({ ...group, id: '900' }) },
    ])
      expect(resolveCursor(next, cursor, false)).toBeUndefined()
  })

  it.each([
    [1, 1, 'ArrowDown', 'ArrowRight'],
    [1, -1, 'ArrowDown', 'ArrowLeft'],
    [-1, 1, 'ArrowUp', 'ArrowRight'],
    [-1, -1, 'ArrowUp', 'ArrowLeft'],
  ] as const)(
    'moves from the anchor by (%i, %i)',
    (dy, dx, vertical, horizontal) => {
      const one = moveRange(grid, anchor, undefined, vertical, false, 8)
      const range = moveRange(grid, anchor, one, horizontal, false, 8)
      const target = cell(900 + dy, 3 + dx)
      expect(range).toEqual({
        far: target,
        top: dy > 0 ? 900 : 899,
        bottom: dy > 0 ? 901 : 900,
        left: dx > 0 ? 3 : 2,
        right: dx > 0 ? 4 : 3,
        rows: 2,
      })
      expect(range).toEqual(extendRange(grid, anchor, target))
      expect(edges(grid, range, anchor)).toEqual({
        top: dy > 0,
        bottom: dy < 0,
        left: dx > 0,
        right: dx < 0,
      })
      expect(edges(grid, range, target)).toEqual({
        top: dy < 0,
        bottom: dy > 0,
        left: dx < 0,
        right: dx > 0,
      })
      expect(extendRange(grid, anchor, anchor)).toBeUndefined()
    },
  )

  it.each([
    ['ArrowUp', false, 902, 4],
    ['ArrowDown', false, 904, 4],
    ['ArrowLeft', false, 903, 3],
    ['ArrowRight', false, 903, 5],
    ['Home', false, 903, 1],
    ['End', false, 903, 5],
    ['PageUp', false, 895, 4],
    ['PageDown', false, 911, 4],
    ['ArrowUp', true, 401, 4],
    ['ArrowDown', true, 1399, 4],
    ['ArrowLeft', true, 903, 1],
    ['ArrowRight', true, 903, 5],
    [' ', false, 903, 4],
  ] as const)(
    '%s with control %s moves the far corner',
    (key, ctrl, row, col) => {
      const range = extendRange(grid, anchor, cell(903, 4))
      expect(moveRange(grid, anchor, range, key, ctrl, 8)?.far).toEqual(
        cell(row, col),
      )
    },
  )

  it('stays within the data columns and result', () => {
    expect(extendRange(grid, cell(2, 3), cell(-1, 0))?.far).toEqual(cell(0, 1))
    expect(extendRange(grid, cell(1997, 3), cell(2000, 6))?.far).toEqual(
      cell(1999, 5),
    )
    expect(
      moveRange(grid, cell(0, 1), undefined, 'ArrowUp', false, 8),
    ).toBeUndefined()
    expect(
      moveRange(grid, cell(0, 1), undefined, 'ArrowLeft', false, 8),
    ).toBeUndefined()
    const range = extendRange(grid, anchor, cell(900, 2))
    expect(
      moveRange(grid, anchor, range, 'ArrowRight', false, 8),
    ).toBeUndefined()
  })

  it.each([-1, 1])('counts at most 500 display rows, step %i', (step) => {
    const end = 900 + step * 499
    const other = extendRange(grid, anchor, cell(900 - step * 499, 2))
    const key = step > 0 ? 'ArrowDown' : 'ArrowUp'
    expect(moveRange(grid, anchor, other, key, true, 8)).toMatchObject({
      rows: 500,
      far: cell(end, 2),
    })
    expect(
      extendRange(source([end, 900 + step]), anchor, cell(end + step, 4)),
    ).toMatchObject({
      rows: 498,
      far: cell(end - step, 4),
    })
    expect(
      resolveRange(grid, anchor, corner(grid, cell(end + step, 4))),
    ).toBeUndefined()
    expect(resolveRange(grid, anchor, corner(grid, cell(end, 4)))?.rows).toBe(
      500,
    )
  })

  it.each([-1, 1])('stops at the first gap, step %i', (step) => {
    const sparse = source([900 + step * 4], [900 + step * 5])
    const end = 900 + step * 3
    expect(extendRange(sparse, anchor, cell(900 + step * 20, 5))?.far).toEqual(
      cell(end, 5),
    )
    for (const key of step < 0
      ? ['ArrowUp', 'PageUp']
      : ['ArrowDown', 'PageDown']) {
      expect(moveRange(sparse, anchor, undefined, key, true, 8)?.far).toEqual(
        cell(end, 3),
      )
    }
    expect(
      extendRange(source([], [900 + step]), anchor, cell(end, 5))?.far,
    ).toEqual(cell(900, 5))
  })

  it('skips consecutive groups in both directions and closes each outline', () => {
    const grouped = source([901, 902])
    const range = extendRange(grouped, anchor, cell(903, 5))
    expect(range?.rows).toBe(2)
    expect(
      moveRange(grouped, anchor, undefined, 'ArrowDown', false, 8)?.far,
    ).toEqual(cell(903, 3))
    expect(moveRange(grouped, anchor, range, 'ArrowUp', false, 8)?.far).toEqual(
      cell(900, 5),
    )
    expect(moveRange(grouped, anchor, range, 'PageUp', false, 2)?.far).toEqual(
      cell(900, 5),
    )
    for (const row of [900, 903]) {
      expect(edges(grouped, range, cell(row, 4))).toEqual({
        top: true,
        bottom: true,
        left: false,
        right: false,
      })
    }
    for (const outside of [
      cell(901, 3),
      cell(903, 2),
      cell(899, 4),
      cell(904, 3),
    ])
      expect(edges(grouped, range, outside)).toBeUndefined()
    const block = extendRange(grid, anchor, cell(903, 5))
    expect(edges(grid, block, cell(902, 4))).toEqual({
      top: false,
      bottom: false,
      left: false,
      right: false,
    })
    expect(edges(grid, block, cell(902, 6))).toBeUndefined()
    expect(edges(grid, undefined, anchor)).toBeUndefined()
  })

  it('resolves by id after rows and columns move, even across the anchor', () => {
    const far = corner(grid, cell(905, 5))
    expect(far).toEqual({ rowId: '905', columnId: 'E', resultKey: 'result' })
    const moved = {
      ...grid,
      columns: columns.toReversed(),
      getRow: (row: number) => item(1800 - row),
    }
    expect(resolveRange(moved, anchor, far)).toEqual(
      extendRange(moved, anchor, cell(895, 1)),
    )
    expect(resolveRange(grid, anchor, corner(grid, cell(900, 1)))?.far).toEqual(
      cell(900, 1),
    )
    expect(resolveRange(grid, anchor, corner(grid, anchor))).toBeUndefined()
  })

  it('drops a missing corner, evicted interior row or changed result', () => {
    const far = corner(grid, cell(905, 5))
    for (const next of [
      source([], [900]),
      source([], [902]),
      source([], [905]),
      source([905]),
      { ...grid, columns: columns.slice(0, 4) },
      { ...grid, resultKey: 'other' },
      { ...grid, rowCount: 905 },
    ])
      expect(resolveRange(next, anchor, far)).toBeUndefined()
    expect(resolveRange(grid, anchor, undefined)).toBeUndefined()
  })

  it.each([
    cell(-1, 1),
    cell(0, 0),
    cell(0, 6),
    cell(1, 3),
    cell(2, 3),
    cell(2000, 3),
  ])('cannot start or copy outside a loaded item cell %o', (start) => {
    const sparse = source([1], [2])
    expect(corner(sparse, start)).toBeUndefined()
    expect(extendRange(sparse, start, anchor)).toBeUndefined()
    expect(copyCells(sparse, start, undefined)).toBeUndefined()
  })
})

describe('writing a range', () => {
  it('does not cut a block too large for a typed paste', () => {
    const input = {
      ...grid,
      columns: Array.from({ length: 201 }, (_, i) => column(String(i))),
    }
    const from = cell(0, 1)
    const range = extendRange(input, from, cell(499, 201))
    expect(copyCells(input, from, range, true)).toBeUndefined()
  })
  const data: RangeSource<number> = {
    ...source([2, 5, 8], [11]),
    columns: [{ ...column('A'), edit: { kind: 'text', value: String } }],
  }
  const start = cell(3, 1)
  const range: CellRange = {
    top: 3,
    bottom: 6,
    left: 1,
    right: 1,
    rows: 3,
    far: cell(6, 1),
  }
  it('clears only loaded item cells and fills down from the first item', () => {
    expect(clearCells(data, start, undefined)).toEqual([
      { rowIndex: 3, columnIndex: 1, value: '' },
    ])
    expect(clearCells(data, start, range)).toEqual(
      [3, 4, 6].map((rowIndex) => ({ rowIndex, columnIndex: 1, value: '' })),
    )
    expect(fillCells(data, range)).toEqual(
      [4, 6].map((rowIndex) => ({ rowIndex, columnIndex: 1, value: '3' })),
    )
  })
  it('repeats outwards, skipping groups and stopping at unloaded rows or the row limit', () => {
    const up = fillRange(data, range, 0),
      down = fillRange(data, range, 20)
    expect(fillRange(data, range, 5)).toBeUndefined()
    expect(up?.top).toBe(0)
    expect(down?.bottom).toBe(10)
    expect(fillRange(grid, range, 1000)?.bottom).toBe(502)
    expect(fillCells(data, range, up)).toEqual([
      { rowIndex: 1, columnIndex: 1, value: '6' },
      { rowIndex: 0, columnIndex: 1, value: '4' },
    ])
    expect(fillCells(data, range, down)).toEqual([
      { rowIndex: 7, columnIndex: 1, value: '3' },
      { rowIndex: 9, columnIndex: 1, value: '4' },
      { rowIndex: 10, columnIndex: 1, value: '6' },
    ])
  })
  it('repeats a single cell down or up over groups', () => {
    const single = { ...range, bottom: 3, rows: 1, far: start }
    expect(fillCells(data, single, fillRange(data, single, 6))).toEqual(
      [4, 6].map((rowIndex) => ({ rowIndex, columnIndex: 1, value: '3' })),
    )
    expect(fillCells(data, single, fillRange(data, single, 0))).toEqual(
      [1, 0].map((rowIndex) => ({ rowIndex, columnIndex: 1, value: '3' })),
    )
  })
  it('keeps a fill across a refetch and checks the two corners before selecting pasted cells', () => {
    const input = {
      ...data,
      columns: [
        {
          ...column('A'),
          copyText: undefined,
          edit: {
            kind: 'text' as const,
            value: (row: { n: number }) => String(row.n),
          },
          cell: (row: { n: number }) => ({
            kind: 'text' as const,
            text: String(row.n),
          }),
        },
      ],
      getRow: (i: number) => ({ ...item(i), row: { n: i } }),
    }
    expect(pasteWindow(input, 3, 1).unchanged(input, range)).toBe(true)
    expect(sameSelection(data, start, range, data, start, { ...range })).toBe(
      true,
    )
    expect(sameSelection(data, start, range, data, start, undefined)).toBe(
      false,
    )
    expect(
      sameSelection(data, start, range, data, start, {
        ...range,
        far: cell(7, 1),
      }),
    ).toBe(false)
    expect(
      sameSelection(data, start, undefined, data, cell(4, 1), undefined),
    ).toBe(false)
    expect(sameSelection(data, start, undefined, data, start, undefined)).toBe(
      true,
    )
    expect(
      sameSelection(
        data,
        start,
        undefined,
        { ...data, getRow: () => item(0) },
        start,
        undefined,
      ),
    ).toBe(false)
  })
  it('checks each value separately and reports the original ids of lost targets', () => {
    let first = 'old'
    const a = {
      ...column('A'),
      edit: { kind: 'text' as const, value: () => first },
    }
    const b = { ...column('B'), edit: { kind: 'text' as const, value: String } }
    const input = { ...data, columns: [a, b] }
    const check = pasteWindow(input, 3, 1).captureValues()
    const proposed = [3, 4].flatMap((rowIndex) =>
      [1, 2].map((columnIndex) => ({ rowIndex, columnIndex, value: 'pasted' })),
    )
    first = 'new'
    const changed = (rowId: string, columnId: string) => ({
      rowId,
      columnId,
      reason: 'changed',
    })
    expect(
      check(
        { ...input, getRow: (i) => (i === 4 ? undefined : data.getRow(i)) },
        proposed,
      ),
    ).toMatchObject({
      proposals: [proposed[1]],
      changed: [changed('3', 'A'), changed('4', 'A'), changed('4', 'B')],
    })
    first = 'old'
    for (const fields of [
      [a],
      [
        a,
        {
          ...column('B'),
          edit: { kind: 'dateRange' as const, value: () => ({}) },
        },
      ],
    ]) {
      expect(check({ ...input, columns: fields }, proposed)).toMatchObject({
        proposals: [proposed[0], proposed[2]],
        changed: [changed('3', 'B'), changed('4', 'B')],
      })
    }
    expect(
      check(
        { ...input, getRow: (i) => data.getRow(i === 3 ? 4 : i === 4 ? 3 : i) },
        proposed,
      ),
    ).toEqual({
      changed: [],
      moved: true,
      proposals: proposed.map((p) => ({ ...p, rowIndex: 7 - p.rowIndex })),
    })
  })
  it('stops a fill when the result, group positions, fields or values change', () => {
    const { unchanged } = pasteWindow(data, 3, 1)
    expect(unchanged(data, range)).toBe(true)
    for (const change of [
      { resultKey: 'new' },
      { rowCount: 6 },
      { getRow: (i: number) => (i === 4 ? undefined : data.getRow(i)) },
      { getRow: (i: number) => (i === 4 ? item(90) : data.getRow(i)) },
      {
        getRow: (i: number) =>
          i === 4 ? { ...item(4), row: 90 } : data.getRow(i),
      },
      { getRow: (i: number) => (i === 5 ? item(5) : data.getRow(i)) },
      { columns: [column('B')] },
      {
        columns: [
          {
            ...column('A'),
            edit: { kind: 'text' as const, value: () => 'changed' },
          },
        ],
      },
    ])
      expect(unchanged({ ...data, ...change }, range)).toBe(false)
  })
})
