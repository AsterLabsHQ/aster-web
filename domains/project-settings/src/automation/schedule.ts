import type { Stage } from '../api'
import type { Condition } from './condition'

export type Clock = {
  readonly localTime: string
  readonly timeZone: string
}

export type Deadline = Clock & {
  readonly source:
    | 'planned_due_date'
    | 'date_field'
    | 'node_planned_start'
    | 'node_planned_due'
  readonly offsetDays?: number
  readonly recurrence?: {
    readonly everyDays: number
    readonly stopWhen?: readonly Condition[]
  }
}

export type Dwell = {
  readonly source: 'status' | 'node'
  readonly durationMinutes: number
}

export type Schedule = Clock & {
  readonly frequency: 'day' | 'week' | 'month'
  readonly every: number
  readonly weekday?: number
  readonly monthDay?: number
  readonly startDate: string
  readonly endDate?: string
}

export type DateWindow = {
  readonly kind: 'date_window'
  readonly source:
    | 'planned_start_date'
    | 'planned_due_date'
    | 'date_field'
    | 'node_completed_date'
    | 'node_planned_start_date'
    | 'node_planned_due_date'
  readonly fromDays: number
  readonly toDays: number
  readonly fieldId?: string
  readonly workflowId?: string
  readonly nodeId?: string
}

export type CollectionFilter =
  | {
      readonly kind: 'status'
      readonly operator: 'in' | 'not_in'
      readonly workflowId?: string
      readonly statusIds: readonly string[]
    }
  | {
      readonly kind: 'status_category'
      readonly operator: 'in' | 'not_in'
      readonly categories: readonly Stage[]
    }
  | {
      readonly kind: 'active_node' | 'workflow_node'
      readonly workflowId: string
      readonly nodeIds: readonly string[]
    }
  | DateWindow

export type Collection = Schedule & {
  readonly filters?: readonly CollectionFilter[]
}
