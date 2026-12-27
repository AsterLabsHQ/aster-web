const project = { kind: 'project' }
const day = { kind: 'property', property: 'created_at', granularity: 'day' }
const count = { id: 'count', operation: 'count' }
const amount = { id: 'amount', operation: 'sum', columnId: 'price' }
const measures = [count, amount]
const query = { dimensions: [project, day], measures }
const one = { dimension: day, measures }
const total = { measures: [count] }
const pivot = { rowDimensions: [1], columnDimensions: [0] }
const table = { type: 'table', dimensions: [1], measureIds: ['amount'] }
const sort = { dimension: 1, direction: 'desc' }

export const validMappings = [
  { query: { ...query, search: '🗂'.repeat(200) }, display: table },
  { query, display: { type: 'bar', dimensions: [], measureIds: [], sort } },
  { query, display: { ...table, sort } },
  { query, display: { type: 'pivot', dimensions: [1, 0], pivot, sort } },
  { query: one, display: { type: 'funnel', measureIds: ['amount'] } },
  {
    query: { measures },
    display: { type: 'indicator', measureIds: ['count'] },
  },
  { display: { ...table, sort } },
  { display: { type: 'pivot', pivot, sort } },
]

export const invalidMappings = [
  { query: { ...query, search: '🗂'.repeat(201) }, display: table },
  { query, display: { type: 'table', dimensions: [2] } },
  { query, display: { type: 'bar', measureIds: ['unknown'] } },
  { query, display: { type: 'line', dimensions: [1] } },
  { query, display: { type: 'donut', dimensions: [0], measureIds: ['count'] } },
  { query: one, display: { type: 'funnel' } },
  { query: one, display: { type: 'indicator', measureIds: ['count'] } },
  { query: total, display: { type: 'area' } },
  { query: total, display: { type: 'table', topN: 10 } },
  { query: one, display: { type: 'bar', sort } },
  { query, display: { ...table, sort: { ...sort, dimension: 0 } } },
  {
    query,
    display: { ...table, sort: { direction: 'asc', measureId: 'count' } },
  },
  { query, display: { type: 'pivot', dimensions: [1], pivot } },
  {
    query,
    display: { type: 'pivot', pivot: { ...pivot, rowDimensions: [2] } },
  },
  {
    query: {
      ...query,
      dimensions: [project, day, { kind: 'column', columnId: 'price' }],
    },
    display: { type: 'pivot', pivot },
  },
  { display: { ...table, sort: { ...sort, dimension: 0 } } },
  { display: { type: 'pivot', pivot: { ...pivot, rowDimensions: [0] } } },
]
