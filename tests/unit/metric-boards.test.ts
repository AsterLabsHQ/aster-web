import { describe, expect, it } from 'vitest'
import type {
  ChartInput,
  MetricChart,
} from '../../domains/metrics/src/data/api'
import {
  nextPosition,
  placement,
  readLayout,
  reposition,
  tiles,
  withLayout,
} from '../../domains/metrics/src/layout'
import { nameIssue } from '../../domains/metrics/src/name'

const input: ChartInput = {
  name: 'Items',
  source: { kind: 'project', projectId: 'p' },
  query: { measures: [{ id: 'count', operation: 'count' }] },
  display: { type: 'indicator' },
  updateMode: 'live',
}
const card: MetricChart = {
  ...input,
  id: 'one',
  revision: 1,
  available: true,
  updateMode: 'live',
}
const opaque = { version: 2, wide: true, position: 8, extra: { order: [4, 5] } }
const base = { version: 1, wide: false, position: 1 } as const

describe('chart placement', () => {
  it('accepts exactly the versioned shape, including a fractional position', () => {
    expect(readLayout({ ...base, position: -0.5 }, 7)).toEqual({
      ...base,
      position: -0.5,
    })
    for (const layout of [
      undefined,
      {},
      opaque,
      { ...base, extra: false },
      { ...base, wide: 0 },
      { ...base, version: '1' },
      { ...base, position: '1' },
      { ...base, position: Infinity },
    ]) {
      expect(readLayout(layout, 7)).toEqual({ ...base, position: 7 })
    }
  })

  it('moves a single chart without rewriting unknown neighbours', () => {
    const source = [
      { ...card, id: 'a', layout: opaque },
      { ...card, id: 'b' },
      { ...card, id: 'c' },
    ]
    const rows = tiles(source)
    expect(nextPosition(rows)).toBe(3)
    const layout = placement(rows, 2, 'up')
    expect(layout).toEqual({ ...base, position: 0.5 })
    if (!layout) throw Error('Missing position')
    const moved = tiles(
      source.map((item) => (item.id === 'c' ? { ...item, layout } : item)),
    )
    expect(moved.map((row) => row.chart.id)).toEqual(['a', 'c', 'b'])
    expect(placement(moved, 1, 'width')).toEqual({ ...layout, wide: true })
    expect(placement(moved, 1, 'down')).toEqual({ ...base, position: 2 })
    expect(placement(moved, -1, 'width')).toBeUndefined()
    expect(placement(moved, 0, 'up')).toBeUndefined()
    expect(placement(moved, 1, 'up')?.position).toBe(-1)
    expect(placement(moved, 2, 'down')).toBeUndefined()
    expect(moved[0]?.chart.layout).toBe(opaque)
  })

  it('moves past a tied group in either direction, keeping the server order inside it', () => {
    const rows = tiles([
      { ...card, id: 'first', layout: { ...base, position: 0 } },
      { ...card, id: 'a', layout: opaque },
      { ...card, id: 'b', layout: base },
      { ...card, id: 'last', layout: { ...base, position: 2 } },
    ])
    expect(rows.map(({ chart }) => chart.id)).toEqual([
      'first',
      'a',
      'b',
      'last',
    ])
    expect(placement(rows, 3, 'up')?.position).toBe(0.5)
    expect(placement(rows, 0, 'down')?.position).toBe(1.5)
    expect(rows[1]?.chart.layout).toBe(opaque)
  })

  it('skips equal positions even if averaging them would round down to zero', () => {
    const tied = { ...base, position: Number.MIN_VALUE }
    const rows = tiles([
      { ...card, id: 'first', layout: { ...base, position: 0 } },
      { ...card, id: 'a', layout: tied },
      { ...card, id: 'b', layout: tied },
    ])
    expect(placement(rows, 0, 'down')?.position).toBeGreaterThan(tied.position)
  })

  it('sends the source, snapshot mode and query back on a layout-only change', () => {
    const other: MetricChart = {
      ...card,
      source: { kind: 'panorama_view', viewId: 'v' },
      display: { type: 'funnel' },
      updateMode: 'snapshot',
      layout: opaque,
    }
    expect(reposition(other, base)).toEqual({
      ...input,
      source: other.source,
      display: other.display,
      updateMode: 'snapshot',
      layout: base,
    })
    expect(withLayout(input, other, 5).layout).toBe(opaque)
    expect(withLayout(input, undefined, 5).layout).toEqual({
      ...base,
      position: 5,
    })
    expect(
      withLayout({ ...input, layout: opaque }, card, 5),
    ).not.toHaveProperty('layout')
    expect(
      reposition(
        {
          id: 'none',
          name: '',
          revision: 1,
          available: false,
          updateMode: 'live',
        },
        base,
      ),
    ).toBeUndefined()
  })
  it('counts characters in a trimmed board name', () => {
    expect(nameIssue('  ')).toBe('required')
    expect(nameIssue('  ' + '🗂'.repeat(120))).toBeUndefined()
    expect(nameIssue('a'.repeat(121))).toBe('long')
  })
})
