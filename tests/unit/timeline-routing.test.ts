import {
  resolveBoundPendingMove,
  type BoundPendingMove,
  type RowBarsState,
} from '../../packages/timeline/src/navigation'
import { describe, expect, it } from 'vitest'
import {
  drawDependency,
  endpointBox,
  indexDependencies,
  routeDependency,
  roundedPath,
  selectDependencies,
} from '../../packages/timeline/src/routing'
import type {
  TimelineDependency,
  TimelineEndpoint,
} from '../../packages/timeline/src/types'

const date = (day: number) => ({ year: 2026, month: 6, day })
const layout = {
  rangeStart: date(2),
  rangeEnd: date(21),
  scale: 'month',
  barHeight: 28,
  diamondSize: 12,
  row: (n: number) => ({ start: n * 40, size: 40 }),
} as const
const box = (left: number, top: number) => ({
  left,
  right: left + 20,
  center: top + 20,
  top,
  bottom: top + 40,
})
const point = (x: number, y: number) => ({ x, y })
const endpoint = (row: number, day = 4): TimelineEndpoint => ({
  row,
  barId: String(row),
  start: date(day),
  end: date(day + 1),
})
const line = (
  id: string,
  from: TimelineEndpoint,
  to: TimelineEndpoint,
  critical = false,
): TimelineDependency => ({
  id,
  from,
  to,
  critical,
  kind: 'finish-to-start',
  violated: false,
})
const unloaded = () => undefined

describe('Timeline dependency routes', () => {
  for (const top of [0, 80]) {
    const a = box(80, 40)
    const boundary = top === 0 ? 39.5 : 79.5
    const y = top + 20
    it(
      'merges direct approaches at the successor lead for row ' + String(top),
      () => {
        expect(routeDependency(a, box(120, top), 'finish-to-start')).toEqual([
          point(100, 60),
          point(108, 60),
          point(108, y),
          point(120, y),
        ])
        expect(routeDependency(a, box(140, top), 'finish-to-finish')).toEqual([
          point(100, 60),
          point(172, 60),
          point(172, y),
          point(160, y),
        ])
        expect(routeDependency(a, box(20, top), 'start-to-finish')).toEqual([
          point(80, 60),
          point(52, 60),
          point(52, y),
          point(40, y),
        ])
      },
    )
    it('detours at the nearest row boundary for row ' + String(top), () => {
      expect(routeDependency(a, box(110, top), 'finish-to-start')).toEqual([
        point(100, 60),
        point(108, 60),
        point(108, boundary),
        point(98, boundary),
        point(98, y),
        point(110, y),
      ])
      expect(routeDependency(a, box(20, top), 'finish-to-finish')).toEqual([
        point(100, 60),
        point(108, 60),
        point(108, boundary),
        point(52, boundary),
        point(52, y),
        point(40, y),
      ])
      expect(routeDependency(a, box(100, top), 'start-to-finish')).toEqual([
        point(80, 60),
        point(72, 60),
        point(72, boundary),
        point(132, boundary),
        point(132, y),
        point(120, y),
      ])
    })
  }
  it('uses the lower boundary even across a wide gap on the same row', () => {
    expect(routeDependency(box(10, 0), box(80, 0), 'finish-to-start')).toEqual([
      point(30, 20),
      point(38, 20),
      point(38, 39.5),
      point(68, 39.5),
      point(68, 20),
      point(80, 20),
    ])
  })
  it('clips boxes and uses rotated milestone corners', () => {
    expect(endpointBox(endpoint(1, 1), layout)).toEqual({
      ...box(0, 40),
      right: 10,
    })
    const diamond = endpointBox(
      { barId: 'm', row: 2, milestone: true, start: date(3), end: date(3) },
      layout,
    )
    expect(diamond?.left).toBeCloseTo(15 - 6 * Math.SQRT2)
    expect(diamond?.right).toBeCloseTo(15 + 6 * Math.SQRT2)
    expect(diamond?.center).toBe(100)
  })
  it('ends clipped routes at either canvas edge without successor arrows', () => {
    const left = { barId: 'left', row: 0, start: date(1), end: date(1) }
    const right = endpoint(2, 23)
    const before = drawDependency(line('a', endpoint(1), left), layout, true)
    expect(before.d).toMatch(/L0 20$/)
    expect(before.end).toBe('none')
    const after = drawDependency(line('b', endpoint(1), right), layout, false)
    expect(after.d).toMatch(/L200 100\.5$/)
    expect(after.end).toBe('none')
    expect(
      drawDependency(line('c', left, endpoint(1)), layout, true).d,
    ).toMatch(/^M0 20/)
  })
  it('draws short stubs with an open end outside the result', () => {
    const missing = { barId: 'outside' }
    expect(
      drawDependency(line('a', endpoint(0), missing), layout, true),
    ).toEqual({ d: 'M40 20L56 20', start: 'none', end: 'circle' })
    expect(
      drawDependency(line('b', missing, endpoint(1)), layout, true),
    ).toEqual({ d: 'M4 60L14 60', start: 'circle', end: 'arrow' })
    expect(routeDependency(undefined, undefined, 'finish-to-start')).toEqual([])
  })
  it('keeps the head clear of the last corner at both stroke widths', () => {
    const direct = line('direct', endpoint(0), endpoint(1, 8))
    expect(drawDependency(direct, layout, false).end).toBe('arrow-high')
    expect(
      drawDependency({ ...direct, kind: 'finish-to-finish' }, layout, false)
        .end,
    ).toBe('arrow-low')
    expect(drawDependency(direct, layout, false).d).toMatch(
      /Q48\.5 60\.5 52\.5 60\.5L54 60\.5$/,
    )
    for (const path of [
      drawDependency(direct, layout, true),
      drawDependency({ ...direct, critical: true }, layout, false),
    ]) {
      expect(path.d).toMatch(/Q48 60 52 60L54 60$/)
      expect(path.end).toBe('arrow')
    }
    expect(
      drawDependency({ ...direct, kind: 'finish-to-finish' }, layout, true).d,
    ).toMatch(/Q92 60 88 60L86 60$/)
    expect(
      routeDependency(box(20, 0), box(59, 40), 'finish-to-start'),
    ).toHaveLength(6)
  })
  it('centers detours over the divider in either direction', () => {
    for (const top of [0, 80]) {
      const route = routeDependency(
        box(80, 40),
        box(80, top),
        'finish-to-start',
      )
      const edge = top === 0 ? 40 : 80
      expect(roundedPath(route, 1)).toContain(
        'L72.5 ' + String(edge - 0.5) + 'Q68.5 ',
      )
      expect(roundedPath(route, 2)).toContain('L72 ' + String(edge) + 'Q68 ')
    }
  })
  it('limits rounding to half the short segment and aligns odd strokes', () => {
    const points = [point(4, 2), point(12, 2), point(12, 6), point(20, 6)]
    expect(roundedPath(points, 2)).toBe(
      'M4 2L10 2Q12 2 12 4L12 4Q12 6 14 6L20 6',
    )
    expect(roundedPath(points, 1)).toBe(
      'M4 2.5L10.5 2.5Q12.5 2.5 12.5 4.5L12.5 4.5Q12.5 6.5 14.5 6.5L20 6.5',
    )
  })
})

describe('Timeline dependency window', () => {
  const a = line('a', endpoint(2), endpoint(4))
  const b = line('b', endpoint(0), endpoint(5))
  const c = line('c', endpoint(5), endpoint(1), true)
  const d = line('d', endpoint(1), endpoint(3))
  const e = line('e', endpoint(4), endpoint(5), true)
  it('draws adjacent and critical crossings and paints highlighted lines last', () => {
    const index = indexDependencies([a, b, c, d, e], 6, unloaded)
    const base = selectDependencies(index, 2, 4, undefined)
    expect(base).toEqual([a, d, c])
    expect(selectDependencies(index, 2, 4, '5', base)).toEqual([a, d, b, c])
    expect(selectDependencies(index, 2, 4, '2', base)).toEqual([d, c, a])
    expect(selectDependencies(index, 2, 2, '5')).toEqual([])
  })
  it('draws a proposed crossing above critical lines', () => {
    const proposed = { ...b, proposed: true }
    const index = indexDependencies([proposed, c, a], 6, unloaded)
    expect(selectDependencies(index, 2, 4, undefined)).toEqual([a, c, proposed])
  })
  it('rejects duplicate IDs, invalid indices and stale schedules', () => {
    expect(() => indexDependencies([a, a], 6, unloaded)).toThrow(
      'TIMELINE_DEPENDENCY_ID',
    )
    for (const row of [-1, 1.5, 6]) {
      expect(() =>
        indexDependencies([line('x', endpoint(row), endpoint(0))], 6, unloaded),
      ).toThrow('TIMELINE_DEPENDENCY_ROW')
    }
    expect(() =>
      indexDependencies([a], 6, (row) => ({
        kind: 'item',
        bar: { id: String(row), start: date(4), end: date(6) },
      })),
    ).toThrow('TIMELINE_DEPENDENCY_DATES')
    expect(() =>
      indexDependencies([a], 6, (row) => ({
        kind: 'item',
        bar: { id: String(row), start: date(4), end: date(5) },
      })),
    ).not.toThrow()
  })
  it('routes 500 dependencies in less than four milliseconds', () => {
    const lines = Array.from({ length: 500 }, (_, i) =>
      line(String(i), endpoint(i, 7), endpoint(i + 1, i % 2 === 0 ? 11 : 3)),
    )
    function batch() {
      const start = performance.now()
      const paths = lines.map((value) => drawDependency(value, layout, false))
      const duration = performance.now() - start
      expect(
        paths.every((path) => path.d.includes('Q') && path.d.startsWith('M')),
      ).toBe(true)
      return duration
    }
    batch()
    const times = Array.from({ length: 11 }, batch).sort((a, b) => a - b)
    console.info('500 dependency paths in ms', times)
    expect(times[5]).toBeLessThan(4)
  })
})

it('waits only for the bound link target and restores the source when that target disappears', () => {
  const bound: BoundPendingMove = {
    resultKey: 'items',
    rangeKey: 'month',
    sourceRow: 1,
    sourceBarId: '1',
    targetBarId: 'linked',
    move: { targetRow: 4, direction: 1, targetMid: 0 },
  }
  function resolve(state: RowBarsState) {
    return resolveBoundPendingMove(bound, 'items', 'month', 8, (row) => {
      expect(row).toBe(4)
      return state
    })
  }
  const other = { id: 'other', start: date(2), end: date(3) }
  const linked = { id: 'linked', start: date(8), end: date(9) }
  const original = { kind: 'restore', row: 1, barId: '1' }
  expect(resolve({ status: 'unloaded' })).toEqual({
    kind: 'pending',
    pending: bound,
  })
  expect(resolve({ status: 'bars', bars: [other, linked] })).toEqual({
    kind: 'focus',
    row: 4,
    barId: 'linked',
  })
  expect(resolve({ status: 'empty' })).toEqual(original)
  expect(resolve({ status: 'bars', bars: [other] })).toEqual(original)
  function unexpectedRow(): never {
    throw Error('Unexpected row lookup')
  }
  expect(
    resolveBoundPendingMove(bound, 'items', 'month', 4, unexpectedRow),
  ).toEqual(original)
  expect(
    resolveBoundPendingMove(bound, 'changed', 'month', 8, unexpectedRow),
  ).toEqual({ kind: 'cancel' })
  expect(
    resolveBoundPendingMove(bound, 'items', 'year', 8, unexpectedRow),
  ).toEqual({ kind: 'cancel' })
})
