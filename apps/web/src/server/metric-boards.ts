import type { MetricFailure, MetricsApi } from '@aster/metrics'
import { HttpError } from '@aster/transport'
import { connectMetricBoards } from '@aster/transport/metric-boards'
import { orNull, settle, type Server } from './guard'

function refusal(error: unknown): MetricFailure {
  if (!(error instanceof HttpError))
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  if (error.status === 403) return 'forbidden'
  if (error.status === 404) return 'missing'
  if (error.status === 409) {
    switch (error.code) {
      case 'stale_metric_board_revision':
      case 'stale_metric_chart_revision':
        return 'conflict'
      case 'stale_metric_board_source':
      case 'stale_query_cursor':
        return 'staleSource'
      case 'metric_chart_unavailable':
      case 'project_unpublished':
        return 'unavailable'
      case 'metric_chart_snapshot_missing':
      case 'metric_chart_snapshot_unavailable':
      case 'metric_chart_snapshot_drilldown_unsupported':
        return 'snapshot'
      case 'metric_chart_limit':
        return 'limit'
    }
  }
  return error.status === 400 || error.status === 413 ? 'invalid' : 'failed'
}

export function openMetricBoards({ token, guard }: Server): MetricsApi {
  const api = connectMetricBoards(token)
  const settled = settle(guard, refusal)
  return {
    list: (projectId, signal) =>
      guard(api.listProjectMetricBoards(projectId, signal)),
    get: (boardId, signal) =>
      orNull(guard(api.getMetricBoard(boardId, signal))),
    create: (projectId, name) =>
      settled(api.createProjectMetricBoard(projectId, { name })),
    update: (boardId, input) => settled(api.updateMetricBoard(boardId, input)),
    remove: (boardId, revision) =>
      settled(api.deleteMetricBoard(boardId, revision)),
    charts: (boardId, signal) =>
      guard(api.listMetricBoardCharts(boardId, signal)),
    createChart: (boardId, input) =>
      settled(api.createMetricBoardChart(boardId, input)),
    updateChart: (boardId, chartId, input) =>
      settled(api.updateMetricBoardChart({ boardId, chartId }, input)),
    removeChart: (boardId, chartId, revision) =>
      settled(api.deleteMetricBoardChart({ boardId, chartId }, revision)),
    query: (boardId, chartId, signal) =>
      settled(api.queryMetricBoardChart({ boardId, chartId }, signal)),
    drilldown: async (boardId, chartId, input, signal) => {
      const page = await settled(
        api.drilldownMetricBoardChart(
          { boardId, chartId },
          { ...input, limit: 50 },
          signal,
        ),
      )
      if (typeof page === 'string') return page
      const items = page.items.map(
        ({
          project,
          projectId,
          record,
          typeName,
          statusName,
          object,
          contribution,
        }) => {
          const owner = project?.id ?? projectId
          if (owner === undefined) throw new Error('METRIC_PROJECT')
          const { id, title, displayCode } = record
          return {
            projectId: owner,
            record: {
              id,
              title,
              ...(displayCode !== undefined && { displayCode }),
            },
            typeName,
            ...(statusName !== undefined && { statusName }),
            ...(object && { object }),
            ...(contribution !== undefined && { contribution }),
          }
        },
      )
      return { ...page, items }
    },
  }
}
