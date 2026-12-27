export type Granularity = 'day' | 'week' | 'month' | 'quarter'

export type MetricDimension =
  | { kind: 'project' }
  | { kind: 'column'; columnId: string; granularity?: Granularity }
  | {
      kind: 'property'
      property: 'created_at' | 'updated_at' | 'start_date' | 'due_date'
      granularity?: Granularity
    }

export type MetricFilter =
  | { all: MetricFilter[] }
  | { any: MetricFilter[] }
  | { fieldId: string; operator: 'is_empty' | 'is_set' }
  | {
      fieldId: string
      operator: 'eq' | 'ne' | 'lt' | 'lte' | 'gt' | 'gte' | 'contains'
      value: string | number | boolean
    }

type Operand = { measureId: string } | { value: string }
export type MetricMeasure =
  | { id: string; operation: 'count'; filter?: MetricFilter }
  | {
      id: string
      operation: 'sum' | 'avg' | 'min' | 'max'
      columnId: string
      filter?: MetricFilter
    }
  | {
      id: string
      operation: 'formula'
      formula: {
        operator: 'add' | 'subtract' | 'multiply' | 'divide'
        left: Operand
        right: Operand
      }
    }

type DateRange = { startDate: string; endDate: string }
export type MetricQuery = {
  object?:
    | 'work_item'
    | 'node'
    | 'subtask'
    | 'node_contributor'
    | 'subtask_contributor'
    | 'node_personal_plan'
    | 'node_personal_workload'
    | 'node_team_workload'
    | 'work_item_personal_workload'
    | 'work_item_team_workload'
  includeDirectSubtasks?: boolean
  teamIds?: string[]
  dateRange?: DateRange
  actualDateRange?: DateRange
  search?: string
  filter?: MetricFilter
  dimension?: MetricDimension
  dimensions?: MetricDimension[]
  measures: MetricMeasure[]
}

export type MetricSort = { direction: 'asc' | 'desc' } & (
  { dimension: number } | { measureId: string }
)

export type MetricDisplay = {
  type:
    | 'bar'
    | 'horizontal_bar'
    | 'line'
    | 'area'
    | 'donut'
    | 'indicator'
    | 'table'
    | 'pivot'
    | 'funnel'
  dimensions?: number[]
  measureIds?: string[]
  sort?: MetricSort
  topN?: number
  showValues?: boolean
  pivot?: { rowDimensions: number[]; columnDimensions: number[] }
}

type ProjectType = { projectId: string; typeId: string }
export type MetricSource =
  | { kind: 'project'; projectId: string }
  | { kind: 'project_view'; projectId: string; viewId: string }
  | { kind: 'panorama_view'; viewId: string }
  | {
      kind: 'cross_project'
      sources: (ProjectType & { filter?: unknown; unavailable?: boolean })[]
      columns?: {
        id: string
        name: string
        mappings: (ProjectType & { fieldId: string })[]
      }[]
    }

export type ChartInput = {
  name: string
  source: MetricSource
  query: MetricQuery
  display: MetricDisplay
  layout?: Record<string, unknown>
  updateMode?: 'live' | 'snapshot'
}

// A viewer may read an available chart without receiving its query or source.
export type MetricChart = Partial<ChartInput> & {
  id: string
  name: string
  revision: number
  available: boolean
  updateMode: 'live' | 'snapshot'
}
