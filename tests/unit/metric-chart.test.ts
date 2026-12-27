import { expect, it } from 'vitest'
import {
  canPlot,
  chartColumns,
  seriesSlots,
  sumKnown,
  type MetricChartProps,
  type MetricSeries,
} from '../../packages/ui/src/metric-chart/model'
import { portions, ring } from '../../packages/ui/src/metric-chart/portions'
import {
  metricAxis,
  metricTicks,
} from '../../packages/ui/src/metric-chart/scale'
import {
  connected,
  groupedBars,
} from '../../packages/ui/src/metric-chart/shapes'

function sample(
  rows: readonly (readonly (number | null)[])[],
): MetricChartProps {
  return {
    label: 'Totals',
    kind: 'bar',
    format: String,
    labels: {
      category: 'Category',
      missing: 'None',
      empty: 'Empty',
      chart: 'Chart',
      table: 'Table',
      other: 'Other',
    },
    categories: rows[0]?.map((_, i) => String(i)) ?? [],
    series: rows.map((values, i) => ({
      id: String(i),
      name: 'Series ' + String(i),
      values,
    })),
  }
}

const size = { width: 120, height: 100 }

function data(
  rows: readonly (readonly (number | null)[])[],
  horizontal = false,
) {
  const chart = sample(rows)
  const columns = chartColumns(chart, seriesSlots(chart.series, new Map()))
  const axis = metricAxis([-5, 0, 5], size, horizontal)
  return { size, count: chart.categories.length, columns, axis }
}

it.each([
  [
    [null, null],
    [0, 1],
  ],
  [[0], [0, 1]],
  [[0.02], [0, 0.01, 0.02]],
  [
    [-0.02, 0.01],
    [-0.02, -0.01, 0, 0.01],
  ],
  [
    [1, 7],
    [0, 2, 4, 6, 8],
  ],
  [
    [-8, null, -2],
    [-8, -6, -4, -2, 0],
  ],
  [
    [-5, 1, 5],
    [-5, 0, 5],
  ],
  [
    [-0.1, null, 0.15],
    [-0.1, 0, 0.1, 0.2],
  ],
])('includes zero and both ends of %j in its marks', (values, ticks) => {
  expect(metricTicks([{ values }])).toEqual(ticks)
})

it('keeps the position of zero finite even when the range overflows', () => {
  const values = [-Number.MAX_VALUE, 0, Number.MAX_VALUE]
  const ticks = metricTicks([{ values }])
  expect(ticks).toEqual(values)
  const axis = metricAxis(ticks, size, false)
  expect(values.map(axis.position)).toEqual([100, 50, 0])
  expect(axis.origin).toBe('M0 50H120')
})

it('keeps the original decimal outside the drawing when precision would be lost', () => {
  const chart = sample([[null]])
  const raw = '900719925474099312345678901234567890.123456'
  const column: MetricSeries = {
    id: 'amount',
    name: 'Amount',
    values: [null],
    exact: [raw],
  }
  const columns = chartColumns({ ...chart, series: [column] }, new Map())
  expect(canPlot(chart, columns)).toBe(false)
  expect(columns[0]?.exact?.[0]).toBe(raw)
  const many = sample(Array.from({ length: 9 }, () => [1]))
  const overflow = { ...many, series: [...many.series, column] }
  expect(canPlot(overflow, chartColumns(overflow, new Map()))).toBe(false)
})

it('adds decimal input exactly before deciding whether Other can be plotted', () => {
  const largest = Number.MAX_SAFE_INTEGER
  expect(sumKnown([null, undefined])).toBeNull()
  expect(sumKnown([0.1, 0.2])).toBe(0.3)
  expect(sumKnown([1e-8, -2e-9])).toBe(8e-9)
  expect(sumKnown([largest, 0.25, -largest])).toBe(0.25)
  expect(sumKnown([largest, 0.25])).toBe('unsafe')
  expect(sumKnown([1, Number.MIN_VALUE])).toBe('unsafe')
  const head = Array.from({ length: 8 }, () => [1])
  const safe = sample([...head, [largest], [0.25], [-largest]])
  expect(chartColumns(safe, new Map()).at(-1)?.values).toEqual([0.25])
  const unsafe = sample([...head, [largest], [0.25]])
  expect(canPlot(unsafe, chartColumns(unsafe, new Map()))).toBe(false)
})

it('uses precise running totals for slices and declines an unsafe donut', () => {
  const parts = portions(sample([[0.1, 0.2, 0.3]]))
  expect(parts.map(({ end }) => end)).toEqual([0.1 / 0.6, 0.5, 1])
  expect(portions(sample([[1, Number.MIN_VALUE]]))).toEqual([])
  expect(
    portions(sample([[1, 2, 3, 4, 5, Number.MAX_SAFE_INTEGER, 1]])),
  ).toEqual([])
  expect(ring(parts, 0).at(0, 0)).toBeUndefined()
})

it('rounds only the free end of a signed bar and leaves a gap for unknown values', () => {
  const vertical = groupedBars(data([[5, -5]]), false)
  expect(vertical.shapes[0]?.d).toBe(
    'M18 50V4a4 4 0 0 1 4 -4h16a4 4 0 0 1 4 4V50ZM78 50V96a4 4 0 0 0 4 4h16a4 4 0 0 0 4 -4V50Z',
  )
  const horizontal = groupedBars(data([[5, null, -5]], true), true)
  expect(horizontal.shapes[0]?.d.match(/M/g)).toHaveLength(2)
  expect(horizontal.shapes[0]?.d).toContain('H116a4 4 0 0 1 4 4')
  expect(horizontal.shapes[0]?.d).toContain('H4a4 4 0 0 0 -4 4')
  expect(horizontal.hit(1, 10, 10)).toBeUndefined()
})

it('separates neighbouring bars and picks the original column', () => {
  const { shapes, hit } = groupedBars(data([[2], [3]]), false)
  expect(shapes.map((path) => path.d.split('V')[0])).toEqual([
    'M35 50',
    'M61 50',
  ])
  expect(hit(0, 42, 36)).toBe(0)
  expect(hit(0, 68, 24)).toBe(1)
})

it('breaks both the line and its fill at a missing position', () => {
  const { shapes, hit } = connected(data([[-5, null, 5]]), true)
  expect(shapes[0]?.d).toBe('M20 100L20 50L20 50ZM100 0L100 50L100 50Z')
  expect(shapes[1]?.d).toBe('M20 100h0M100 0h0')
  expect(hit(0, 20, 98)).toBe(0)
  expect(hit(1, 60, 50)).toBeUndefined()
  const overlap = connected(data([[4], [4.1]]), false)
  expect(overlap.hit(0, 60, 10)).toBeUndefined()
})

it('uses eight persistent slots and reserves gray for the rest', () => {
  const chart = sample(Array.from({ length: 10 }, (_, i) => [i, null]))
  const slots = seriesSlots(chart.series, new Map())
  const columns = chartColumns(chart, slots)
  expect(columns.map((column) => column.color)).toEqual([
    0, 1, 2, 3, 4, 5, 6, 7, 8,
  ])
  expect(columns.at(-1)).toMatchObject({ name: 'Other', values: [17, null] })
  expect(chart.series).toHaveLength(10)
  const remaining = chart.series.slice(1)
  const moved = seriesSlots(remaining, slots)
  expect(moved.get('1')).toBe(1)
  expect(moved.get('8')).toBe(0)
  expect(seriesSlots(remaining, moved)).toBe(moved)
})

it('preserves the order of slices and exposes the first member of Other', () => {
  const parts = portions(sample([[2, 1, 1, 1, 1, 2, 2]]))
  expect(parts).toHaveLength(6)
  expect(parts[5]).toEqual({
    row: 5,
    name: 'Other',
    color: 8,
    value: 4,
    end: 1,
  })
  const { at, shapes } = ring(parts, 100)
  expect(at(50, 50)).toBeUndefined()
  expect(at(50, 10)?.row).toBe(0)
  expect(at(10, 50)?.row).toBe(5)
  expect(shapes.map((slice) => slice.color)).toEqual([0, 1, 2, 3, 4, 8])
  const single = ring(portions(sample([[null, 5]])), 100)
  expect(single.shapes[0]?.d.match(/A/g)).toHaveLength(4)
  expect(single.at(50, 90)?.row).toBe(1)
  expect(portions(sample([[2, -1]]))).toEqual([])
})
