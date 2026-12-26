import type { CancellationSignal, Reading } from '@aster/platform'
import type { RecordPlace } from '../record/api'

export type SprintState = 'planned' | 'active' | 'completed'

export type Sprint = {
  readonly id: string
  readonly displayCode?: string
  readonly title: string
  readonly typeId: string
  readonly state: SprintState
  readonly startDate?: string
  readonly dueDate?: string
  // Without the items that ended early.
  readonly itemCount: number
  readonly completedItemCount: number
  readonly estimateMinutes: number
  readonly completedEstimateMinutes: number
}

export type SprintTotals = {
  readonly itemCount: number
  readonly estimateMinutes: number
}

export type SprintItem = {
  readonly id: string
  readonly displayCode?: string
  readonly title: string
  readonly typeId: string
  readonly status: string
  readonly statusCategory: 'todo' | 'in_progress' | 'done' | 'terminated'
  readonly estimateMinutes?: number
  readonly scope: 'initial' | 'added' | 'removed'
  readonly completed: boolean
}

// What a day closed with.
type SprintDay = {
  readonly date: string
  readonly inScope: number
  // Unknown when the statuses of the day are.
  readonly remaining?: number
}

export type SprintReport = {
  readonly sprint: Sprint
  readonly committed: SprintTotals
  readonly added: SprintTotals
  readonly removed: SprintTotals
  readonly completed: SprintTotals
  readonly incomplete: SprintTotals
  readonly items: readonly SprintItem[]
  readonly dailyTrend: readonly SprintDay[]
  readonly historyComplete: boolean
}

// What somebody sees who moves the items on. The revision belongs to it.
type SprintLeaving = {
  readonly revision: string
  readonly unfinished: number
  // Those of the same type that still take items.
  readonly targets: readonly Sprint[]
}

export type SprintRefusal =
  | 'stale'
  | 'forbidden'
  | 'gone'
  // The other sprint is over, or holds too many items.
  | 'target'
  | 'full'
  | 'failed'

export function sprintRefusal(status: number, code: string): SprintRefusal {
  switch (code) {
    case 'stale_revision':
      return 'stale'
    case 'sprint_target_unavailable':
      return 'target'
    case 'sprint_too_large':
      return 'full'
    default:
      return status === 403 ? 'forbidden' : status === 404 ? 'gone' : 'failed'
  }
}

export type SprintsApi = {
  readonly list: (
    projectId: string,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<{
    readonly items: readonly Sprint[]
    readonly nextCursor?: string
  }>
  // `null`: there is no such sprint, or this person cannot see it.
  readonly report: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<SprintReport | null>
  readonly leaving: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<SprintLeaving>
  // Moves everything that is not finished. Without a target it is in no sprint then.
  readonly moveUnfinished: (
    place: RecordPlace,
    revision: string,
    targetSprintId: string | undefined,
  ) => Promise<
    { readonly moved: number; readonly skipped: number } | SprintRefusal
  >
}

export const reportReading = (
  api: SprintsApi,
  place: RecordPlace,
): Reading<SprintReport | null> => ({
  kind: 'detail',
  name: ['sprint', place.projectId, place.recordId],
  staleTime: 0,
  read: (signal) => api.report(place, signal),
})
