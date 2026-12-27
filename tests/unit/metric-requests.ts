import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import { connectMetricBoards } from '@aster/transport/metric-boards'
import { record } from '../browser/records'
import { invalidMappings, validMappings } from './metric-mappings'

const projectId = 'apollo'
export const boardId = '01981f3e-0000-7d3a-9c41-000000000003'
export const chartId = '01981f3e-0000-7d3a-9c41-000000000004'
const params = { boardId, chartId }
const board = {
  id: boardId,
  name: 'Progress',
  spaceId: 'design',
  projectId,
  accessMode: 'restricted',
  revision: 1,
  canEdit: true,
  canDelete: false,
  canManageAccess: false,
  filters: { assigneeMemberIds: ['maya'] },
}
const rename = {
  name: 'Progress this week',
  filters: board.filters,
  revision: 1,
}
const input = {
  name: 'By week',
  source: { kind: 'project' as const, projectId },
  query: {
    dimensions: [
      {
        kind: 'property' as const,
        property: 'created_at' as const,
        granularity: 'week' as const,
      },
    ],
    measures: [{ id: 'items', operation: 'count' as const }],
  },
  display: { type: 'bar' as const, showValues: true },
  layout: { version: 2, alignment: { side: 'right' } },
}
const chart = {
  ...input,
  id: chartId,
  owner: { kind: 'metric_board', id: boardId },
  updateMode: 'live',
  revision: 1,
  available: true,
}
const change = { ...input, name: 'New items by week', revision: 1 }
const revisions = {
  boardRevision: 2,
  chartRevision: 2,
  sourceRevision: 'A'.repeat(43),
}
const keys = ['2026-12-21']
const bucket = { key: null, keys, rowCount: 1, values: { items: '1' } }
const aggregate = { ...revisions, buckets: [bucket], permissionFiltered: true }
const question = {
  ...revisions,
  keys,
  measureId: 'items',
  limit: 50,
  cursor: 'more',
}
const item = {
  project: { id: projectId, spaceId: 'design', name: 'Apollo' },
  spaceName: 'Design',
  typeName: 'Story',
  record: { ...record, canEdit: true, createdAt: '2026-12-22T09:00:00Z' },
  contribution: '1',
}
const page = { ...revisions, items: [item], nextCursor: 'last' }
export const metricAnswers: readonly (readonly [string, unknown])[] = [
  ['listProjectMetricBoards', { items: [board] }],
  ['createProjectMetricBoard', board],
  ['getMetricBoard', board],
  ['updateMetricBoard', { ...board, name: rename.name, revision: 2 }],
  ['listMetricBoardCharts', { items: [chart] }],
  ['createMetricBoardChart', chart],
  ['updateMetricBoardChart', { ...chart, name: change.name, revision: 2 }],
  ['queryMetricBoardChart', aggregate],
  ['drilldownMetricBoardChart', page],
]

export function metricRequest(
  id: string,
  body: Record<string, unknown> | undefined,
) {
  switch (id) {
    case 'deleteMetricBoard':
    case 'deleteMetricBoardChart':
      expect(body).toBeUndefined()
      return [['revision', '2']]
    case 'createProjectMetricBoard':
      expect(body).toStrictEqual({ name: board.name })
      break
    case 'updateMetricBoard':
      expect(body).toStrictEqual(rename)
      break
    case 'createMetricBoardChart':
      expect(body).toStrictEqual(input)
      break
    case 'updateMetricBoardChart':
      expect(body).toStrictEqual(change)
      break
    case 'queryMetricBoardChart':
      expect(body).toStrictEqual({})
      break
    case 'drilldownMetricBoardChart':
      expect(body).toStrictEqual(question)
      break
    default:
      return undefined
  }
  return []
}

export async function callMetricBoards(token: Token, signal: Cancellation) {
  const api = connectMetricBoards(token)
  expect(await api.listProjectMetricBoards(projectId, signal)).toStrictEqual([
    board,
  ])
  expect(
    await api.createProjectMetricBoard(projectId, { name: board.name }),
  ).toStrictEqual(board)
  expect(await api.getMetricBoard(boardId, signal)).toStrictEqual(board)
  expect(await api.updateMetricBoard(boardId, rename)).toStrictEqual({
    ...board,
    name: rename.name,
    revision: 2,
  })
  expect(await api.listMetricBoardCharts(boardId, signal)).toStrictEqual([
    chart,
  ])
  expect(await api.createMetricBoardChart(boardId, input)).toStrictEqual(chart)
  expect(await api.updateMetricBoardChart(params, change)).toStrictEqual({
    ...chart,
    name: change.name,
    revision: 2,
  })
  expect(await api.queryMetricBoardChart(params, signal)).toStrictEqual(
    aggregate,
  )
  expect(
    await api.drilldownMetricBoardChart(params, question, signal),
  ).toMatchObject({
    ...revisions,
    items: [{ record: { id: record.id }, contribution: '1' }],
    nextCursor: 'last',
  })
  await api.deleteMetricBoardChart(params, 2)
  await api.deleteMetricBoard(boardId, 2)
}

const api = connectMetricBoards(() => 'csrf')
const { signal } = new AbortController()
const { source, query, ...visible } = chart

it('preserves undisclosed settings and rejects an inconsistent board or chart', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const { display, ...hidden } = visible
  const items = [visible, { ...hidden, id: record.id, available: false }]
  send.mockResolvedValueOnce(Response.json({ items }))
  expect(await api.listMetricBoardCharts(boardId, signal)).toStrictEqual(items)
  for (const patch of [
    { owner: { kind: 'metric_board', id: record.id } },
    { available: false },
    { query: { ...query, dimension: { kind: 'project' } } },
    { source: { ...source, viewId: 'v' } },
    {
      display: {
        ...display,
        sort: { direction: 'desc', measureId: 'items', dimension: 0 },
      },
    },
    { layout: [] },
    { revision: '1' },
  ]) {
    send.mockResolvedValueOnce(
      Response.json({ items: [{ ...chart, ...patch }] }),
    )
    await expect(api.listMetricBoardCharts(boardId, signal)).rejects.toThrow()
  }
  for (const patch of [
    { projectId: 'unrelated' },
    { extra: true },
    { accessMode: 'space' },
  ]) {
    send.mockResolvedValueOnce(
      Response.json({ items: [{ ...board, ...patch }] }),
    )
    await expect(
      api.listProjectMetricBoards(projectId, signal),
    ).rejects.toThrow()
  }
})

it('checks display references without changing inherited maps or requiring hidden queries', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const patch of validMappings) {
    const items = [{ ...('query' in patch ? chart : visible), ...patch }]
    send.mockResolvedValueOnce(Response.json({ items }))
    expect(await api.listMetricBoardCharts(boardId, signal)).toStrictEqual(
      items,
    )
  }
  for (const patch of invalidMappings) {
    const items = [{ ...('query' in patch ? chart : visible), ...patch }]
    send.mockResolvedValueOnce(Response.json({ items }))
    await expect(api.listMetricBoardCharts(boardId, signal)).rejects.toThrow()
  }
})

it('keeps exact measure values and verifies the three drilldown revisions', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const exact = {
    ...aggregate,
    buckets: [{ ...bucket, values: { amount: '9'.repeat(4096), empty: null } }],
  }
  send.mockResolvedValueOnce(Response.json(exact))
  expect(await api.queryMetricBoardChart(params, signal)).toStrictEqual(exact)
  for (const patch of [
    { key: 'duplicate' },
    { rowCount: -1 },
    { values: { items: 1 } },
    { values: { items: 'NaN' } },
  ]) {
    send.mockResolvedValueOnce(
      Response.json({ ...aggregate, buckets: [{ ...bucket, ...patch }] }),
    )
    await expect(api.queryMetricBoardChart(params, signal)).rejects.toThrow()
  }
  for (const patch of [
    { boardRevision: 1 },
    { chartRevision: 1 },
    { sourceRevision: 'A'.repeat(42) + 'E' },
    { items: [{ ...item, contributions: { items: '1' } }] },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...page, ...patch }))
    await expect(
      api.drilldownMetricBoardChart(params, question, signal),
    ).rejects.toThrow()
  }
})

it('rejects invalid metric requests before sending them', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  await expect(api.createMetricBoardChart(boardId, change)).rejects.toThrow(
    'TRANSPORT_PRECONDITION',
  )
  await expect(
    api.updateMetricBoardChart(params, { ...change, revision: 0 }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  await expect(
    api.createMetricBoardChart(boardId, {
      ...input,
      display: { ...input.display, dimensions: [1] },
    }),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    api.updateMetricBoardChart(params, {
      ...change,
      display: { ...input.display, measureIds: ['unknown'] },
    }),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    api.drilldownMetricBoardChart(
      params,
      { ...question, sourceRevision: 'abc' },
      signal,
    ),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(api.deleteMetricBoardChart(params, -1)).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
})
