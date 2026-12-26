import { describe, expect, it } from 'vitest'
import {
  corner,
  resolveCursor,
  resolveRange,
} from '../../packages/grid/src/range'
import {
  movingRow,
  placement,
  rowDrop,
  rowStep,
} from '../../packages/grid/src/row-order'
import {
  clearSelection,
  headerState,
  setRows,
} from '../../packages/grid/src/row-selection'
import type { DisplayRow, GridColumn } from '../../packages/grid/src/types'
import { write } from '../../packages/grid/src/write'

function item(id: string, groupId: string): DisplayRow<string> {
  return {
    kind: 'item',
    id,
    groupId,
    row: id,
    depth: 0,
    expanded: false,
    expandable: false,
  }
}
function group(id: string, count: number): DisplayRow<string> {
  return {
    kind: 'group',
    id,
    label: id,
    count,
    countLabel: String(count),
    collapsed: false,
  }
}
const rows = [
  group('one', 4),
  item('a', 'one'),
  item('b', 'one'),
  item('c', 'one'),
  item('d', 'one'),
  group('two', 3),
  item('b', 'two'),
  item('x', 'two'),
  undefined,
]
const columns: GridColumn<string>[] = [
  {
    id: 'title',
    header: 'Title',
    width: 128,
    minWidth: 96,
    maxWidth: 320,
    cell: (text) => ({ kind: 'text', text }),
    edit: { kind: 'text', value: (text) => text },
  },
]
const source = {
  resultKey: 'work',
  rowCount: rows.length,
  columns,
  getRow: (index: number) => rows.at(index),
}
const picked = setRows(clearSelection(), ['b', 'c'], true, 6)

describe('manual row order', () => {
  it('moves selected items together and skips them when finding a neighbor', () => {
    const from = movingRow(source, 2, picked)
    if (!from) throw Error('Expected a draggable row')
    expect(from.selection).toBe(picked)
    const above = rowStep(source, from, -1)
    const below = rowStep(source, from, 1)
    if (!above || !below) throw Error('Expected two neighbors')
    expect(placement(above)).toEqual({ beforeId: 'a' })
    expect(placement(below)).toEqual({ afterId: 'd' })
    expect(rowDrop(source, from, 1, 'before')).toEqual(above)
    expect(rowDrop(source, from, 4, 'after')).toEqual(below)
    expect(rowDrop(source, from, 3, 'before')).toBeUndefined()
    expect(rowDrop(source, from, 2, 'after')).toBeUndefined()
  })

  it('moves an unselected item alone and ignores its current gap', () => {
    const from = movingRow(source, 1, picked)
    if (!from) throw Error('Expected a draggable row')
    expect(from.selection).toEqual({ mode: 'some', ids: new Set(['a']) })
    expect(rowDrop(source, from, 2, 'before')).toBeUndefined()
    expect(rowDrop(source, from, 2, 'after')).toEqual(rowStep(source, from, 1))
    expect(rowStep(source, from, -1)).toBeUndefined()
  })

  it('stops at group boundaries and unloaded rows', () => {
    const from = movingRow(source, 7, picked)
    if (!from) throw Error('Expected a draggable row')
    expect(rowDrop(source, from, 4, 'before')).toBeUndefined()
    expect(rowDrop(source, from, 5, 'after')).toBeUndefined()
    expect(rowDrop(source, from, 8, 'after')).toBeUndefined()
    expect(rowStep(source, from, 1)).toBeUndefined()
    expect(movingRow(source, 0, picked)).toBeUndefined()
    expect(movingRow(source, 8, picked)).toBeUndefined()
  })
})

describe('an item in several groups', () => {
  it('keeps both ends of a range and follows the correct occurrence', () => {
    const start = { row: 2, column: 1 }
    const far = { row: 6, column: 1 }
    const identity = corner(source, far)
    expect(resolveRange(source, start, identity)).toEqual({
      far,
      rows: 4,
      top: 2,
      bottom: 6,
      left: 1,
      right: 1,
    })
    expect(resolveCursor(source, { ...start, identity }, false)).toEqual({
      ...far,
      identity,
    })
  })

  it('counts each ID only once for selection and writes', () => {
    expect(headerState(picked, 2, () => ['b', 'b'])).toBe('mixed')
    expect(headerState(picked, 2, () => ['b', 'b', 'c'])).toBe(true)
    const snapshot = {
      ...source,
      enabled: true,
      canEdit: () => true,
      cellStatus: undefined,
    }
    const first = { rowIndex: 2, columnIndex: 1, value: 'new' }
    const second = { ...first, rowIndex: 6 }
    expect(write(snapshot, [first, second])).toEqual({
      cells: [
        {
          rowId: 'b',
          columnId: 'title',
          kind: 'text',
          previous: 'b',
          value: 'new',
        },
      ],
      skipped: [],
    })
    expect(write(snapshot, [first, { ...second, value: 'other' }])).toEqual({
      cells: [],
      skipped: [{ rowId: 'b', columnId: 'title', reason: 'invalid' }],
    })
  })
})
