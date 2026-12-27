import { describe, expect, it } from 'vitest'
import type {
  MetricChart,
  MetricDisplay,
} from '../../domains/metrics/src/data/api'
import { ordered, type Row } from '../../domains/metrics/src/order'
import { projectResult } from '../../domains/metrics/src/result'
import {
  bucket,
  captions,
  card,
  input,
  labels,
  names,
  results,
} from './metric-result-data'

function row(key: string | null, label: string): Row {
  return { groups: [{ key, label }], values: new Map<string, string | null>() }
}

const timeline: MetricChart = {
  ...card,
  query: {
    dimensions: [
      { kind: 'column', columnId: 'assignee' },
      { kind: 'property', property: 'created_at', granularity: 'month' },
    ],
    measures: input.query.measures,
  },
}

const members = [
  { id: 'a', name: 'Ada' },
  { id: 'b', name: 'Ben' },
]
const split = results(
  bucket(['a', '2026-02-01'], '1'),
  bucket(['a', '2026-10-01'], '10'),
  bucket(['b', '2025-12-01'], '5'),
  bucket(['b', '2026-02-01'], '9'),
  bucket(['b', '2026-10-01'], '3'),
)

function project(display: MetricDisplay) {
  return projectResult(
    timeline,
    display,
    split,
    { ...names, members },
    labels,
    captions,
  )
}

describe('metric bucket order', () => {
  it.each(['en', 'zh-CN'])(
    'sorts %s months by ISO key across New Year, with missing groups last',
    (locale) => {
      const en = locale === 'en'
      const rows = [
        row(null, en ? 'None' : '无'),
        row('2026-10-01', en ? 'Oct 2026' : '2026年10月'),
        row('2026-04-01', en ? 'Apr 2026' : '2026年4月'),
        row('2025-12-01', en ? 'Dec 2025' : '2025年12月'),
        row('2026-02-01', en ? 'Feb 2026' : '2026年2月'),
        row('2026-01-01', en ? 'Jan 2026' : '2026年1月'),
      ]
      function months(direction: 'asc' | 'desc') {
        return ordered(
          [...rows],
          { type: 'line', sort: { dimension: 0, direction } },
          [0],
          locale,
        ).map(({ groups }) => groups[0]?.key)
      }
      const keys = [
        '2025-12-01',
        '2026-01-01',
        '2026-02-01',
        '2026-04-01',
        '2026-10-01',
      ]
      expect(months('asc')).toEqual([...keys, null])
      expect(months('desc')).toEqual([...keys.toReversed(), null])
    },
  )

  it.each([
    { locale: 'en', expected: ['Ada', '成员2', '成员10'] },
    { locale: 'zh-CN', expected: ['成员2', '成员10', 'Ada'] },
  ])(
    'compares names using numeric collation in $locale',
    ({ locale, expected }) => {
      const result = results(
        bucket([null], '0'),
        bucket(['a'], '1'),
        bucket(['b'], '2'),
        bucket([''], '3'),
        bucket(['c'], '4'),
      )
      const chart: MetricChart = {
        ...card,
        query: {
          dimension: { kind: 'column', columnId: 'assignee' },
          measures: input.query.measures,
        },
      }
      const people = {
        ...names,
        members: [
          { id: 'a', name: '成员10' },
          { id: 'b', name: 'Ada' },
          { id: 'c', name: '成员2' },
        ],
      }
      function sorted(direction: 'asc' | 'desc') {
        return projectResult(
          chart,
          { type: 'bar', sort: { dimension: 0, direction } },
          result,
          people,
          labels,
          { ...captions, locale },
        )
      }
      expect(sorted('asc').categories).toEqual([...expected, 'None', 'None'])
      expect(sorted('desc').categories).toEqual([
        ...expected.toReversed(),
        'None',
        'None',
      ])
    },
  )

  it.each(['line', 'area'] as const)(
    'orders the displayed time axis of an unsorted %s before limiting categories',
    (type) => {
      const plot = project({ type, dimensions: [1, 0], topN: 2 })
      expect(plot.categories).toEqual(['2025-12', '2026-02'])
      expect(plot.series.map(({ name, values }) => [name, values])).toEqual([
        ['Ben', [5, 9]],
        ['Ada', [null, 1]],
      ])
      expect(plot.selection(1, 1)?.input.keys).toEqual(['a', '2026-02-01'])
      expect(plot.selection(0, 1)).toBeUndefined()
    },
  )

  it('honors the saved time direction on a reordered display before applying the category limit', () => {
    const plot = project({
      type: 'line',
      dimensions: [1, 0],
      sort: { dimension: 1, direction: 'desc' },
      topN: 2,
    })
    expect(plot.categories).toEqual(['2026-10', '2026-02'])
    expect(plot.series.map(({ values }) => values)).toEqual([
      [10, 1],
      [3, 9],
    ])
    expect(plot.selection(0, 0)?.input.keys).toEqual(['a', '2026-10-01'])
  })

  it('keeps every series for the top categories even when other buckets rank between them', () => {
    const plot = project({
      type: 'horizontal_bar',
      dimensions: [1, 0],
      sort: { measureId: 'count', direction: 'desc' },
      topN: 2,
    })
    expect(plot.categories).toEqual(['2026-10', '2026-02'])
    expect(plot.series.map(({ name, values }) => [name, values])).toEqual([
      ['Ada', [10, 1]],
      ['Ben', [3, 9]],
    ])
    expect(plot.selection(0, 1)?.input.keys).toEqual(['b', '2026-10-01'])
    expect(plot.selection(1, 0)?.input.keys).toEqual(['a', '2026-02-01'])
  })

  it('keeps server order for an unsorted table and limits complete bucket tuples', () => {
    const plot = project({ type: 'table', dimensions: [1, 0], topN: 2 })
    expect(plot.categories).toEqual(['2026-02 / Ada', '2026-10 / Ada'])
    expect(plot.series[0]?.values).toEqual([1, 10])
  })

  it('recognizes a date field grouped by day with no explicit period', () => {
    const chart: MetricChart = {
      ...card,
      query: {
        dimension: { kind: 'column', columnId: 'due' },
        measures: input.query.measures,
      },
    }
    const types = [
      {
        id: 'task',
        name: 'Task',
        fields: [{ id: 'due', name: 'Due', kind: 'date' }],
      },
    ]
    const result = results(
      bucket([null], '1'),
      bucket(['2026-02-01'], '2'),
      bucket(['2025-12-31'], '3'),
    )
    const plot = projectResult(
      chart,
      { type: 'area' },
      result,
      { ...names, types },
      labels,
      captions,
    )
    expect(plot.categories).toEqual(['2025-12-31', '2026-02-01', 'None'])
    expect(plot.series[0]?.values).toEqual([3, 2, 1])
  })

  it('orders a viewer’s date axis even when the query is hidden', () => {
    const display: MetricDisplay = {
      type: 'line',
      dimensions: [1, 0],
      measureIds: ['count'],
    }
    const viewer: MetricChart = {
      id: 'viewer',
      name: 'Monthly items',
      available: true,
      revision: 7,
      updateMode: 'live',
      display,
    }
    const plot = projectResult(
      viewer,
      display,
      split,
      { ...names, members },
      labels,
      captions,
    )
    expect(plot.categories).toEqual(['2025-12-01', '2026-02-01', '2026-10-01'])
    expect(plot.selection(0, 0)?.input.keys).toEqual(['b', '2025-12-01'])
  })
})
