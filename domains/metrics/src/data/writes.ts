import { useOnScreen } from '@aster/platform'
import type { ChartInput, MetricBoard, MetricChart, MetricsApi } from './api'
import { useBoardCache, useBoardListRefresh } from './queries'

export function useCreateBoard(api: MetricsApi, projectId: string) {
  const here = useOnScreen()
  const refresh = useBoardListRefresh(api, projectId)
  return async (name: string) => {
    const saved = await api.create(projectId, name)
    if (!here()) return
    if (typeof saved !== 'string') refresh()
    return saved
  }
}

export function useBoardWrites(
  api: MetricsApi,
  projectId: string,
  boardId: string,
) {
  const cache = useBoardCache(api, projectId, boardId)
  const here = useOnScreen()
  return {
    refresh: cache.refresh,
    saveBoard: async (board: MetricBoard, name?: string) => {
      const { revision, filters } = board
      const saved =
        name === undefined
          ? await api.remove(board.id, revision)
          : await api.update(board.id, {
              name,
              revision,
              ...(filters && { filters }),
            })
      if (!here()) return
      if (typeof saved !== 'string')
        cache.changed(saved === true ? null : saved)
      if (saved === 'conflict') {
        const current = await cache.reread()
        if (here()) return { saved, current }
        return
      }
      return { saved }
    },
    saveChart: async (chart: MetricChart | undefined, input: ChartInput) => {
      const saved = chart
        ? await api.updateChart(boardId, chart.id, {
            ...input,
            revision: chart.revision,
          })
        : await api.createChart(boardId, input)
      if (!here()) return
      if (typeof saved !== 'string') cache.saved(saved)
      if (saved === 'conflict' && chart) {
        const latest = await cache.charts()
        if (here())
          return { saved, current: latest?.find((row) => row.id === chart.id) }
        return
      }
      return { saved }
    },
    removeChart: async (chart: MetricChart) => {
      const saved = await api.removeChart(boardId, chart.id, chart.revision)
      if (!here()) return
      if (saved === true) cache.removed(chart.id)
      if (saved === 'conflict') {
        const latest = await cache.charts()
        if (here())
          return { saved, current: latest?.find((row) => row.id === chart.id) }
        return
      }
      return { saved }
    },
  }
}
