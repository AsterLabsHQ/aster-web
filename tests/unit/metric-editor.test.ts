import { describe, expect, it } from 'vitest'
import type {
  MetricChart,
  MetricDimension,
} from '../../domains/metrics/src/data/api'
import {
  dimensionsFor,
  fits,
  kinds,
  openOrder,
} from '../../domains/metrics/src/editor/choices'
import {
  changeGroups,
  chartInput,
  chartIssues,
  newChart,
  openChart,
} from '../../domains/metrics/src/editor/draft'
import {
  bucketName,
  projectFields,
  viewerBucketName,
  type BucketLabels,
  type MetricNames,
} from '../../domains/metrics/src/editor/names'

const names: MetricNames = {
  projectId: 'p',
  projectName: 'Project',
  members: [{ id: 'u', name: 'Alex' }],
  types: [
    {
      id: 'task',
      name: 'Task',
      workflow: { statuses: [{ id: 'done', name: 'Done' }] },
      fields: [
        { id: 'flag', name: 'Flag', kind: 'boolean' },
        { id: 'score', name: 'Score', kind: 'number' },
        { id: 'when', name: 'Delivery', kind: 'date' },
        { id: 'owner', name: 'Owner', kind: 'member' },
        {
          id: 'priority',
          name: 'Priority',
          kind: 'select',
          options: [{ id: 'high', label: 'Urgent' }],
        },
      ],
    },
  ],
}
const byPriority: MetricDimension = { kind: 'column', columnId: 'priority' }
const chart: MetricChart = {
  id: 'chart',
  name: 'Items',
  revision: 3,
  available: true,
  updateMode: 'live',
  source: { kind: 'project', projectId: 'p' },
  query: { dimension: byPriority, measures: [{ id: 'n', operation: 'count' }] },
  display: { type: 'bar', measureIds: ['n'], dimensions: [0] },
  layout: { future: true },
}

describe('the metric chart editor', () => {
  it.each(kinds)('opens the saved %s input unchanged', (kind) => {
    const form = { ...newChart(), name: 'Items', kind, showValues: true }
    if (kind === 'indicator') form.dimensions = []
    const input = chartInput(form, names)
    if (!input) throw Error('EXPECTED_INPUT')
    expect(input.display).toEqual({ type: kind, showValues: true })
    expect(input.source).toEqual(chart.source)
    expect(input.query.measures).toEqual([{ id: 'm1', operation: 'count' }])
    expect(input.query.dimensions).toEqual(
      kind === 'indicator' ? undefined : form.dimensions,
    )
    const saved: MetricChart = { ...chart, ...input, updateMode: 'live' }
    expect(openChart(saved, names)).toEqual(form)
  })

  it.each(['sum', 'avg', 'min', 'max'] as const)(
    'preserves %s, grouping, opaque layout and limit',
    (operation) => {
      const input = openChart(chart, names)
      if (!input) throw Error('EXPECTED_FORM')
      const measures = [{ id: 'amount', operation, columnId: 'score' }]
      const sort = { measureId: 'amount', direction: 'desc' } as const
      const draft = {
        ...input,
        measures,
        top: '25',
        view: { ...input.view, sort: openOrder(sort) },
      }
      const saved = chartInput(draft, names, chart)
      expect(saved?.layout).toEqual(chart.layout)
      expect(saved?.query).toEqual({
        object: 'work_item',
        dimension: byPriority,
        measures,
      })
      expect(saved?.display).toEqual({
        type: 'bar',
        showValues: false,
        topN: 25,
        sort,
      })
      expect(openChart({ ...chart, ...saved }, names)).toEqual(draft)
    },
  )

  it('accepts two time levels and clears incompatible order on ungrouping', () => {
    const draft = { ...newChart(), name: 'Dates' }
    const dimension: MetricDimension = {
      kind: 'column',
      columnId: 'when',
      granularity: 'week',
    }
    const grouped = changeGroups(
      draft,
      [...draft.dimensions, dimension],
      draft.measures,
    )
    const sort = { dimension: 1, direction: 'asc' } as const
    const ordered = {
      ...grouped,
      view: { ...grouped.view, sort: openOrder(sort) },
    }
    expect(chartInput(ordered, names)?.display.sort).toEqual(sort)
    const total = changeGroups(ordered, [], ordered.measures)
    expect(total.kind).toBe('indicator')
    expect(total.view.sort).toEqual([])
    expect(chartInput(total, names)?.query).not.toHaveProperty('dimensions')
    expect(
      chartIssues({ ...draft, dimensions: [byPriority, byPriority] }, names)
        .repeated,
    ).toBe(true)
  })

  it('requires dimensions and measures appropriate to each presentation', () => {
    expect(kinds.filter((kind) => fits(kind, 0, 1))).toEqual([
      'indicator',
      'table',
    ])
    expect(kinds.filter((kind) => fits(kind, 0, 2))).toEqual(['table'])
    expect(fits('donut', 1, 2)).toBe(false)
    expect(fits('donut', 2, 1)).toBe(false)
    expect(fits('area', 2, 2)).toBe(true)
    expect(
      dimensionsFor(projectFields(names)).filter(
        (group) => group.kind === 'column',
      ),
    ).toEqual([
      { kind: 'column', columnId: 'flag' },
      { kind: 'column', columnId: 'when', granularity: 'month' },
      byPriority,
    ])
  })

  it('rejects invalid lengths and limits', () => {
    for (const name of ['  ', 'a'.repeat(121)])
      expect(chartInput({ ...newChart(), name }, names)).toBeUndefined()
    const sample = { ...newChart(), name: '例'.repeat(120) }
    expect(chartInput({ ...sample, top: '200' }, names)?.display.topN).toBe(200)
    for (const top of ['0', '201', '2.5', '1e2'])
      expect(chartInput({ ...sample, top }, names)).toBeUndefined()
  })

  it('leaves unfamiliar configurations intact for the read-only dialog', () => {
    const changes: Partial<MetricChart>[] = [
      { source: { kind: 'project', projectId: 'elsewhere' } },
      { source: { kind: 'panorama_view', viewId: 'v' } },
      {
        query: { object: 'node', measures: [{ id: 'a', operation: 'count' }] },
      },
      {
        query: {
          measures: [
            {
              id: 'calc',
              operation: 'formula',
              formula: {
                operator: 'add',
                left: { value: '8' },
                right: { value: '9' },
              },
            },
          ],
        },
      },
      { updateMode: 'snapshot' },
      {
        display: {
          type: 'pivot',
          pivot: { rowDimensions: [0], columnDimensions: [] },
        },
      },
      { display: { type: 'funnel' } },
      { display: { type: 'bar', measureIds: ['other'] } },
      { available: false },
    ]
    for (const change of changes)
      expect(openChart({ ...chart, ...change }, names)).toBeUndefined()
  })
})

const labels: BucketLabels = {
  none: 'None',
  unknown: 'Unknown',
  yes: 'Yes',
  no: 'No',
  total: 'Total',
  weekOf: (day) => 'Week of ' + day,
  quarterOf: (year, quarter) => year + ' Q' + String(quarter),
}

describe('bucket labels', () => {
  it('resolves choices across types without interpreting an ambiguous option ID', () => {
    const other = {
      id: 'bug',
      name: 'Bug',
      fields: [
        {
          id: 'priority',
          name: 'Priority',
          kind: 'select',
          options: [
            { id: 'high', label: 'Critical' },
            { id: 'low', label: 'Low' },
          ],
        },
      ],
    }
    const shared = { ...names, types: [...names.types, other] }
    const field = projectFields(shared).find((entry) => entry.id === 'priority')
    const options = field?.options ?? []
    expect(options.map((option) => option.label)).toEqual([
      'Urgent',
      'Critical',
      'Low',
    ])
    expect(new Set(options.map((option) => option.id)).size).toBe(3)
    expect(bucketName(byPriority, 'Critical', shared, labels)).toBe('Critical')
    expect(bucketName(byPriority, 'low', shared, labels)).toBe('Low')
    expect(bucketName(byPriority, 'high', shared, labels)).toBe('Unknown')
  })

  it.each([
    ['type', 'task', 'Task'],
    ['status', 'done', 'Done'],
    ['assignee', 'u', 'Alex'],
    ['owner', 'u', 'Alex'],
    ['priority', 'high', 'Urgent'],
    ['priority', 'Urgent', 'Urgent'],
    ['flag', 'false', 'No'],
    ['when', '2026-02-29', 'Unknown'],
    ['status', '', 'None'],
    ['status', 'gone', 'Unknown'],
  ] as const)('names %s and %s with no raw keys', (columnId, key, expected) => {
    expect(bucketName({ kind: 'column', columnId }, key, names, labels)).toBe(
      expected,
    )
    expect(viewerBucketName(key, names, labels)).toBe(expected)
  })
  it('distinguishes empty buckets, grand totals, calendar periods and ambiguous hidden fields', () => {
    expect(bucketName(byPriority, null, names, labels)).toBe('None')
    expect(bucketName(undefined, null, names, labels)).toBe('Total')
    expect(
      bucketName(
        { kind: 'property', property: 'created_at', granularity: 'quarter' },
        '2026-10-01',
        names,
        labels,
      ),
    ).toBe('2026 Q4')
    expect(viewerBucketName('2026-10-01', names, labels)).toBe('2026-10-01')
    expect(
      viewerBucketName(
        'done',
        { ...names, members: [{ id: 'done', name: 'Robin' }] },
        labels,
      ),
    ).toBe('Unknown')
  })
})
