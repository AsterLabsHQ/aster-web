import type { CancellationSignal } from '@aster/platform'
import type {
  RecordFilter,
  RecordGroupBy,
  RecordLaneBy,
  RecordQuestion,
  RecordSort,
} from '../record/api'

export type ViewQuickFilter = {
  readonly id: string
  readonly name: string
  readonly filter: RecordFilter
}

export type ViewSchedule = {
  readonly layout?: 'table' | 'gantt' | 'calendar'
  readonly calendar?: {
    readonly startFieldId: string
    readonly endFieldId?: string
  }
  readonly columns?: readonly string[]
  readonly showTasks?: boolean
  readonly showDependencies?: boolean
  readonly nodeFilter?: {
    readonly scheduleRequired?: boolean
    readonly name?: string
    readonly statuses?: readonly (
      'inactive' | 'waiting' | 'active' | 'completed' | 'skipped'
    )[]
    readonly assigneeIds?: readonly string[]
    readonly scheduled?: boolean
  }
  readonly zoom?: 'day' | 'week' | 'month' | 'quarter' | 'year'
  readonly colorBy?: RecordGroupBy
}

// Only for a board with columns by status.
export type ViewBoard = {
  readonly swimlaneBy?: RecordLaneBy
  readonly columnLimits?: readonly {
    readonly statusId: string
    readonly limit: number
  }[]
}

type ViewFields = Pick<RecordQuestion, 'formulaSort'> & {
  readonly name: string
  readonly visibility: 'private' | 'shared'
  readonly schedule?: ViewSchedule
  readonly board?: ViewBoard
  readonly search?: string
  readonly statusId?: string
  readonly assigneeId?: string
  // Another way to group a board, by a select field. A view has only one of the two.
  readonly groupFieldId?: string
  readonly groupBy?: RecordGroupBy
  readonly columns?: readonly string[]
  readonly filter?: RecordFilter
  readonly fieldSorts?: RecordSort[]
  readonly quickFilters?: readonly ViewQuickFilter[]
}

// A projection for the current reader. Its revision protects the settings only.
export type SavedView = ViewFields & {
  readonly id: string
  readonly revision: string
  readonly lifecycleRevision?: string
  readonly typeId?: string
  readonly mode: 'list' | 'tree' | 'metrics' | 'board'
  readonly scope?: 'condition' | 'fixed'
  readonly criteriaAudience?: 'view_readers' | 'project_administrators'
  readonly accessMode?: string
  readonly descending: boolean
  readonly canEdit: boolean
  readonly canQuery: boolean
  readonly canDelete: boolean
  readonly canManageAccess: boolean
  readonly canReplaceCriteria: boolean
  readonly stale?: boolean
}

export type NewView = ViewFields & {
  readonly mode: 'list' | 'board'
  readonly typeId: string
  readonly descending?: boolean
}

export type ViewEdit = NewView & {
  readonly revision: string
  readonly replaceCriteria?: boolean
}

export type ViewRefusal =
  'stale' | 'bound' | 'forbidden' | 'invalid' | 'gone' | 'failed'

export type SavedViewsApi = {
  readonly listSavedViews: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<readonly SavedView[]>
  // A missing or hidden view has no settings that the page can open.
  readonly getSavedView: (
    projectId: string,
    viewId: string,
    signal: CancellationSignal,
  ) => Promise<SavedView | null>
  readonly createSavedView: (
    projectId: string,
    body: NewView,
  ) => Promise<SavedView | ViewRefusal>
  readonly updateSavedView: (
    projectId: string,
    viewId: string,
    body: ViewEdit,
  ) => Promise<SavedView | ViewRefusal>
  readonly deleteSavedView: (
    projectId: string,
    viewId: string,
    lifecycleRevision: string,
  ) => Promise<undefined | ViewRefusal>
}
