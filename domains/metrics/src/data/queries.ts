import type { CancellationSignal, Reading } from '@aster/platform'
import { useAnswer, useKept, useRefreshOf } from '@aster/platform'
import type {
  MetricBoard,
  MetricChart,
  MetricsApi,
  DrilldownInput,
  MetricResult,
  MetricFailure,
} from './api'

function detail<T>(
  name: readonly unknown[],
  read: Reading<T>['read'],
): Reading<T> {
  return {
    kind: 'detail',
    name: ['metric-boards', ...name],
    staleTime: 0,
    read,
  }
}
function list(api: MetricsApi, projectId: string) {
  return detail(['project', projectId], (signal) => api.list(projectId, signal))
}
function boardReading(api: MetricsApi, id: string) {
  return detail(['board', id], (signal) => api.get(id, signal))
}
function chartsReading(api: MetricsApi, id: string) {
  return detail(['board', id, 'charts'], (signal) => api.charts(id, signal))
}
function chartReading(api: MetricsApi, board: MetricBoard, chart: MetricChart) {
  return detail(
    ['board', board.id, 'result', chart.id, board.revision, chart.revision],
    (signal) => api.query(board.id, chart.id, signal),
  )
}
const keep = <T>(value: T) => value

export function useBoards(api: MetricsApi, projectId: string) {
  return useAnswer({ ...list(api, projectId), select: keep })
}
export function useBoard(api: MetricsApi, id: string) {
  return useAnswer({ ...boardReading(api, id), select: keep })
}
export function useCharts(api: MetricsApi, id: string) {
  return useAnswer({ ...chartsReading(api, id), select: keep })
}
export function usePeople<T>(
  projectId: string,
  fetchMembers: (id: string, signal: CancellationSignal) => Promise<T>,
) {
  return useAnswer({
    kind: 'metadata',
    name: ['members', 'project', projectId],
    staleTime: 60_000,
    read: (signal) => fetchMembers(projectId, signal),
    select: keep,
  })
}
export function useReport(
  api: MetricsApi,
  board: MetricBoard,
  chart: MetricChart,
) {
  const reading = chartReading(api, board, chart)
  const refresh = useRefreshOf()
  const answer = useAnswer({
    ...reading,
    select: keep<MetricResult | MetricFailure>,
  })
  return {
    answer,
    refresh: () => {
      void refresh(reading)
    },
    refreshBoard: () => {
      void refresh(boardReading(api, board.id))
    },
  }
}

export function useDrill(
  api: MetricsApi,
  boardId: string,
  chartId: string,
  input: DrilldownInput,
  attempt: number,
) {
  return useAnswer({
    kind: 'preview',
    name: ['metric-items', boardId, chartId, input, attempt],
    staleTime: 0,
    read: (signal) => api.drilldown(boardId, chartId, input, signal),
    select: keep,
  })
}

export function useBoardCache(
  api: MetricsApi,
  projectId: string,
  boardId: string,
) {
  const current = useKept(boardReading(api, boardId))
  const charts = useKept(chartsReading(api, boardId))
  const refresh = useRefreshOf()
  return {
    refresh: () => {
      void current.refresh()
    },
    changed: (saved: MetricBoard | null) => {
      current.change(() => saved)
      void refresh(list(api, projectId))
    },
    reread: current.read,
    charts: charts.read,
    saved: (saved: MetricChart) => {
      const previous = charts.get()?.find((row) => row.id === saved.id)
      charts.change((rows) =>
        rows.some((row) => row.id === saved.id)
          ? rows.map((row) => (row.id === saved.id ? saved : row))
          : [...rows, saved],
      )
      // A name changes server order, which determines positions for opaque layouts.
      if (previous?.name !== saved.name) void charts.refresh()
    },
    removed: (id: string) => {
      charts.change((rows) => rows.filter((row) => row.id !== id))
    },
  }
}
export function useBoardListRefresh(api: MetricsApi, projectId: string) {
  const refresh = useRefreshOf()
  return () => {
    void refresh(list(api, projectId))
  }
}
