import type { CancellationSignal } from '@aster/platform'
import type { ChartInput, MetricChart } from './chart'

export type {
  ChartInput,
  Granularity,
  MetricChart,
  MetricDimension,
  MetricDisplay,
  MetricFilter,
  MetricMeasure,
  MetricQuery,
  MetricSort,
  MetricSource,
} from './chart'

export type MetricBoard = {
  id: string
  name: string
  spaceId: string
  projectId?: string
  accessMode: 'project' | 'space' | 'restricted'
  canEdit: boolean
  canDelete: boolean
  canManageAccess: boolean
  revision: number
  filters?: {
    createdFrom?: string
    createdBefore?: string
    assigneeMemberIds?: string[]
    workItemTypes?: { projectId: string; typeId: string }[]
  }
}

type Revisions = {
  boardRevision: number
  chartRevision: number
  sourceRevision: string
}

export type MetricBucket = {
  key: string | null
  keys?: (string | null)[]
  rowCount: number
  values: Record<string, string | null>
}
export type MetricResult = Revisions & {
  permissionFiltered?: boolean
  buckets: MetricBucket[]
  snapshot?: { id: string; capturedAt: string; chartRevision: number }
}

export type DrilldownInput = Revisions & {
  keys: (string | null)[]
  measureId: string
  cursor?: string
}
export type DrilldownPage = Revisions & {
  permissionFiltered?: boolean
  nextCursor?: string
  items: {
    projectId: string
    record: { id: string; title: string; displayCode?: string }
    typeName: string
    statusName?: string
    object?: { id: string; name: string; memberId?: string }
    contribution?: string
  }[]
}

export type MetricFailure =
  | 'conflict'
  | 'staleSource'
  | 'unavailable'
  | 'forbidden'
  | 'missing'
  | 'invalid'
  | 'limit'
  | 'snapshot'
  | 'failed'

type Answer<T> = Promise<T | MetricFailure>
export type MetricsApi = {
  list: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<MetricBoard[]>
  get: (
    boardId: string,
    signal: CancellationSignal,
  ) => Promise<MetricBoard | null>
  charts: (
    boardId: string,
    signal: CancellationSignal,
  ) => Promise<MetricChart[]>
  query: (
    boardId: string,
    chartId: string,
    signal: CancellationSignal,
  ) => Answer<MetricResult>
  drilldown: (
    boardId: string,
    chartId: string,
    input: DrilldownInput,
    signal: CancellationSignal,
  ) => Answer<DrilldownPage>
  create: (projectId: string, name: string) => Answer<MetricBoard>
  update: (
    boardId: string,
    input: Pick<MetricBoard, 'name' | 'revision' | 'filters'>,
  ) => Answer<MetricBoard>
  remove: (boardId: string, revision: number) => Answer<true>
  createChart: (boardId: string, input: ChartInput) => Answer<MetricChart>
  updateChart: (
    boardId: string,
    chartId: string,
    input: ChartInput & { revision: number },
  ) => Answer<MetricChart>
  removeChart: (
    boardId: string,
    chartId: string,
    revision: number,
  ) => Answer<true>
}
