import type { CancellationSignal } from '@aster/platform'
import type { NodeTarget } from '../bulk/workflow/nodes'
import type { RecordSnapshot, RecordChange, RecordRefusal, Days } from './shape'

// An item as a list shows it.
export type RecordRow = Pick<
  RecordSnapshot,
  | 'id'
  | 'displayCode'
  | 'typeId'
  | 'title'
  | 'status'
  | 'schedule'
  | 'sprintId'
  | 'freeze'
  | 'termination'
  | 'values'
  | 'assigneeIds'
  | 'revision'
> & {
  readonly canEdit: boolean
  readonly createdAt: string
  readonly statusName: string
  readonly statusCategory: NonNullable<
    RecordSnapshot['workflow']
  >['statuses'][number]['category']
  readonly statusColor?: string
  readonly actions: {
    readonly update: boolean
    readonly batchUpdate: boolean
    readonly archive?: boolean
    readonly delete?: boolean
    readonly transition: boolean
  }
  readonly writableFieldIds: readonly string[]
  readonly batchAllowed: boolean
  readonly nodeTargets?: readonly NodeTarget[]
  // Node commands own the status. The target read reports this even without a direct step.
  readonly hasNodeFlow?: boolean
  readonly targets: readonly {
    readonly status: string
    readonly allowed: boolean
    readonly hasForm?: boolean
    readonly requiresForm?: boolean
    readonly willArchive?: boolean
    readonly code?: string
    readonly message?: string
  }[]
  // The workflow of its type is another one by now. It keeps its own.
  readonly hasNewWorkflowVersion?: boolean
}

export type RecordSelector =
  | { readonly fieldId: string; readonly part?: 'start' | 'end' }
  | {
      readonly property:
        | 'title'
        | 'number'
        | 'type'
        | 'status'
        | 'assignee'
        | 'created_at'
        | 'updated_at'
        | 'start_date'
        | 'due_date'
        | 'estimate_minutes'
        | 'state'
        | 'sprint'
    }

export type RecordCondition = RecordSelector & {
  readonly operator:
    | 'eq'
    | 'ne'
    | 'lt'
    | 'lte'
    | 'gt'
    | 'gte'
    | 'contains'
    | 'not_contains'
    | 'is_empty'
    | 'is_set'
    | 'any_of'
    | 'none_of'
    | 'all_of'
    | 'within'
  readonly value?: string | number | boolean | string[] | Days
  // Whoever asks belongs to the list of people.
  readonly includeCurrentMember?: true
  // Whole days, weeks or months, counted from today.
  readonly relativeDate?: {
    readonly unit: 'day' | 'week' | 'month'
    readonly from: number
    readonly to: number
  }
}
export type RecordFilter =
  { all: RecordFilter[] } | { any: RecordFilter[] } | RecordCondition

export type RecordSortKey =
  | { readonly fieldId: string }
  | {
      readonly property:
        | 'title'
        | 'number'
        | 'status'
        | 'created_at'
        | 'updated_at'
        | 'start_date'
        | 'due_date'
        | 'manual'
    }
export type RecordSort = RecordSortKey & { readonly direction: 'asc' | 'desc' }

// The items of a type that a list shows, and their order.
export type RecordQuestion = {
  readonly projectId: string
  readonly typeId: string
  readonly viewId?: string
  readonly quickFilterIds?: string[]
  readonly fieldIds?: string[]
  readonly formulaSort?: {
    readonly fieldId: string
    readonly direction: 'asc' | 'desc'
  }
  readonly sort?: 'created_desc' | 'created_asc' | 'title_asc' | 'title_desc'
  // `''`: every item.
  readonly search: string
  readonly filter: RecordFilter | undefined
  // Up to three. An attached view can supply its own order.
  readonly sorts: RecordSort[]
}

export type RecordGroupBy =
  | { readonly fieldId: string }
  | { readonly property: 'status' | 'type' | 'assignee' }

// What divides the columns of a board into lanes.
export type RecordLaneBy =
  { readonly fieldId: string } | { readonly property: 'assignee' }

type RecordGrouping = {
  readonly groupBy: RecordGroupBy
  // Only with columns by status.
  readonly swimlaneBy?: RecordLaneBy | undefined
}

export type RecordGroup = {
  // Missing for items without a value. Boolean keys are the strings true and false.
  readonly key?: string
  readonly count: number
  readonly statusName?: string
  readonly statusCategory?: RecordRow['statusCategory']
  readonly statusColor?: string
}

export type RecordGroups = {
  readonly configRevision: number
  readonly viewRevision?: string
  readonly total: number
  readonly unreadable: number
  readonly groups: readonly RecordGroup[]
  readonly swimlanes?: readonly RecordGroup[]
  // Where a lane meets a column. The ones without items are missing.
  readonly cells?: readonly {
    readonly statusId: string
    readonly laneKey?: string
    readonly count: number
  }[]
}

export type RecordPlacement =
  | { readonly beforeId: string; readonly afterId?: never }
  | { readonly afterId: string; readonly beforeId?: never }

export type RecordPart = {
  readonly viewRevision?: string
  readonly items: readonly RecordRow[]
  // How many items the whole answer has.
  readonly total: number
  // The version of the project's types that the answer knows.
  readonly configRevision: number
}

// What a list changes in one of several items.
export type RecordEdit = {
  readonly recordId: string
  readonly revision: string
  readonly change: Omit<RecordChange, 'roleAssignments'>
}

// What the list of a project asks for besides.
export type RecordListApi = {
  readonly group: (
    question: RecordQuestion,
    grouping: RecordGrouping,
    signal: CancellationSignal,
  ) => Promise<RecordGroups>
  // A part of a long answer, from the item at `offset`.
  readonly query: (
    question: RecordQuestion,
    window: {
      readonly offset: number
      readonly limit: number
      readonly forBoard?: boolean
    },
    signal: CancellationSignal,
  ) => Promise<RecordPart>
  // Where the item stands in the answer, from 0. `null`: it does not belong to it.
  readonly locate: (
    question: RecordQuestion,
    recordId: string,
    signal: CancellationSignal,
  ) => Promise<number | null>
  readonly rank: (
    projectId: string,
    ids: readonly string[],
    placement: RecordPlacement,
  ) => Promise<RecordRefusal | 'placement' | undefined>
  // Changes all of them or none. The answer has the new revisions.
  readonly changeAll: (
    projectId: string,
    configRevision: number,
    edits: readonly RecordEdit[],
    placement?: RecordPlacement,
    archiveIds?: readonly string[],
  ) => Promise<
    | readonly { readonly id: string; readonly revision: string }[]
    | RecordRefusal
    | 'placement'
  >
}
