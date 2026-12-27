import type {
  ChartInput,
  MetricBucket,
  MetricChart,
  MetricResult,
} from '../../domains/metrics/src/data/api'
import type { MetricLabels } from '../../domains/metrics/src/editor/labels'

export const input: ChartInput = {
  name: 'Items',
  source: { kind: 'project', projectId: 'p' },
  query: { measures: [{ id: 'count', operation: 'count' }] },
  display: { type: 'indicator' },
  updateMode: 'live',
}
export const card: MetricChart = {
  ...input,
  id: 'one',
  revision: 1,
  available: true,
  updateMode: 'live',
}
export const names = {
  projectId: 'p',
  projectName: 'Project',
  types: [],
  members: [{ id: 'u', name: 'Uma' }],
}
export const labels: MetricLabels = {
  unknown: 'Unknown',
  yes: 'Yes',
  no: 'No',
  total: 'Total',
  none: 'None',
  project: 'Project',
  status: 'Status',
  type: 'Type',
  assignee: 'Assignee',
  weekOf: (key) => key,
  quarterOf: (year) => year,
  of: (op, name) => op + ' ' + name,
  kinds: {
    bar: '',
    line: '',
    horizontal_bar: '',
    area: '',
    table: '',
    indicator: '',
    donut: '',
    pivot: '',
    funnel: '',
  },
  properties: {
    created_at: 'Created',
    updated_at: 'Changed',
    start_date: 'Start',
    due_date: 'Due',
  },
  operations: {
    count: 'Count',
    sum: 'Sum',
    avg: 'Average',
    min: 'Min',
    max: 'Max',
    formula: 'Formula',
  },
  periods: { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter' },
}
export const captions = {
  locale: 'en',
  measure: String,
  join: (parts: string[]) => parts.join(' / '),
}
export const revisions = {
  boardRevision: 4,
  chartRevision: 7,
  sourceRevision: 'x'.repeat(43),
}
export const bucket = (
  keys: (string | null)[],
  count: string | null,
): MetricBucket => ({ key: null, keys, rowCount: 1, values: { count } })
export const results = (...buckets: MetricBucket[]): MetricResult => ({
  ...revisions,
  buckets,
})
