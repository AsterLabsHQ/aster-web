import type { Page } from '@playwright/test'
import { members, record, recordId, serveRecord } from './records'
import { projects } from './session'

export const boardId = recordId.slice(0, -2) + '81'
export const chartId = recordId.slice(0, -2) + '82'
const second = recordId.slice(0, -2) + '83'
const root = '/open/v1/metric-boards/' + boardId
const collection = '/open/v1/projects/apollo/metric-boards'
const board = {
  id: boardId,
  projectId: 'apollo',
  spaceId: 'design',
  name: 'Delivery',
  accessMode: 'restricted',
  canEdit: true,
  canManageAccess: false,
  canDelete: true,
  revision: 7,
}
export const input = {
  name: 'Arrivals',
  source: { kind: 'project', projectId: 'apollo' },
  query: {
    object: 'work_item',
    dimensions: [
      { kind: 'property', property: 'created_at', granularity: 'month' },
    ],
    measures: [{ id: 'm1', operation: 'count' }],
  },
  display: { type: 'bar', showValues: false },
  updateMode: 'live',
  layout: { version: 1, wide: false, position: 0 },
}
const saved = {
  ...input,
  owner: { kind: 'metric_board', id: boardId },
  id: chartId,
  revision: 3,
  available: true,
}
export const revisions = {
  boardRevision: 7,
  chartRevision: 3,
  sourceRevision: 'A'.repeat(43),
}

export async function serveMetrics(
  page: Page,
  mode:
    'new' | 'viewer' | 'conflict' | 'failure' | 'unknown' | 'drill' | 'stale',
) {
  await serveRecord(page)
  const viewer = mode === 'viewer'
  const state = {
    writes: [] as object[],
    drills: [] as object[],
    queries: [] as string[],
    board: { ...board, canEdit: !viewer, canDelete: !viewer },
    chart:
      mode === 'unknown'
        ? { ...saved, display: { ...input.display, type: 'funnel' } }
        : saved,
  }
  let boardExists = mode !== 'new'
  let chartExists = mode !== 'new'
  await page.route('/open/v1/projects/apollo/members', (route) =>
    route.fulfill({ json: { items: members } }),
  )
  await page.route(collection, (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as { name: string }
      state.writes.push(body)
      boardExists = true
      state.board = { ...state.board, name: body.name }
      return route.fulfill({ status: 201, json: state.board })
    }
    return route.fulfill({ json: { items: boardExists ? [state.board] : [] } })
  })
  await page.route(root, (route) => route.fulfill({ json: state.board }))
  await page.route(root + '/charts', (route) => {
    if (route.request().method() === 'POST') {
      const body = route.request().postDataJSON() as typeof input
      state.writes.push(body)
      chartExists = true
      state.chart = { ...saved, ...body }
      return route.fulfill({ status: 201, json: state.chart })
    }
    const shown = viewer
      ? {
          ...saved,
          source: undefined,
          query: undefined,
          display: { ...saved.display, dimensions: [0], measureIds: ['m1'] },
        }
      : state.chart
    const items = chartExists ? [shown] : []
    if (mode === 'failure')
      items.push({ ...saved, id: second, name: 'Departures' })
    return route.fulfill({ json: { items } })
  })
  await page.route(root + '/charts/' + chartId, (route) => {
    const body = route.request().postDataJSON() as typeof input & {
      revision: number
    }
    state.writes.push(body)
    if (mode === 'conflict' && state.writes.length === 1) {
      state.chart = {
        ...saved,
        name: 'Their chart',
        revision: 4,
        layout: { ...saved.layout, wide: true },
      }
      return route.fulfill({
        status: 409,
        json: { code: 'stale_metric_chart_revision', message: '' },
      })
    }
    state.chart = { ...state.chart, ...body, revision: body.revision + 1 }
    return route.fulfill({ json: state.chart })
  })
  await page.route(root + '/charts/*:query', (route) => {
    const id = route.request().url().includes(second) ? second : chartId
    state.queries.push(id)
    if (
      id === second &&
      state.queries.filter((item) => item === second).length === 1
    )
      return route.abort()
    return route.fulfill({
      json: {
        ...revisions,
        chartRevision: state.chart.revision,
        permissionFiltered: true,
        buckets: [
          { key: null, keys: ['2026-12-01'], rowCount: 2, values: { m1: '2' } },
        ],
      },
    })
  })
  await page.route(root + '/charts/*:drilldown', (route) => {
    const body = route.request().postDataJSON() as { cursor?: string }
    state.drills.push(body)
    const firstPage = body.cursor === undefined || body.cursor === ''
    if (mode === 'stale')
      return route.fulfill({
        status: 409,
        json: { code: 'stale_metric_board_source', message: '' },
      })
    return route.fulfill({
      json: {
        ...revisions,
        ...(firstPage && { nextCursor: 'more' }),
        items: [
          {
            project: projects[0],
            spaceName: 'Design',
            typeName: 'Story',
            contribution: '1',
            record: {
              ...record,
              id: firstPage ? recordId.slice(0, -2) + '84' : recordId,
              canEdit: true,
              createdAt: '2026-12-22T09:00:00Z',
              title: firstPage ? 'First item' : record.title,
            },
          },
        ],
      },
    })
  })
  return state
}
