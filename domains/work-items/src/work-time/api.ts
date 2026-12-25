import type { CancellationSignal, Reading } from '@aster/platform'
import type { RecordPlace } from '../record/api'

export type WorkTimeEntry = {
  readonly id: string
  readonly workDate: string
  readonly minutes: number
  readonly description?: string
  readonly revision: number
  // Logged on a node of the item, not on the item itself.
  readonly nodeId?: string
}

export type WorkTimePage = {
  readonly items: readonly WorkTimeEntry[]
  readonly nextCursor?: string
}

export type WorkTimeSummaryGroup = {
  readonly memberId?: string
  readonly totalMinutes: number
}

export type WorkTimeSummary = {
  readonly totalMinutes: number
  readonly groups: readonly WorkTimeSummaryGroup[]
}

export type NewWorkTimeEntry = {
  readonly workDate: string
  readonly minutes: number
  readonly description?: string
}

export type UpdatedWorkTimeEntry = {
  readonly revision: number
  readonly workDate: string
  readonly minutes: number
  readonly description?: string
}

export type WorkTimeRefusal =
  | 'disabled'
  | 'forbidden'
  | 'gone'
  | 'dailyLimit'
  | 'voided'
  | 'stale'
  | 'failed'

export function workTimeRefusal(status: number, code: string): WorkTimeRefusal {
  if (status === 403)
    return code === 'work_time_tracking_disabled' ? 'disabled' : 'forbidden'
  if (status === 404) return 'gone'
  if (status === 409) {
    switch (code) {
      case 'work_time_daily_limit_exceeded':
        return 'dailyLimit'
      case 'work_time_entry_voided':
        return 'voided'
      case 'stale_work_time_entry_revision':
        return 'stale'
      case 'record_archived':
        return 'gone'
      default:
        return 'failed'
    }
  }
  return 'failed'
}

export type WorkTimeApi = {
  // `null`: this person does not have permission to read team work time summaries.
  readonly summary: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<WorkTimeSummary | null>
  readonly list: (
    place: RecordPlace,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<WorkTimePage>
  readonly create: (
    place: RecordPlace,
    key: string,
    entry: NewWorkTimeEntry,
  ) => Promise<WorkTimeEntry | WorkTimeRefusal>
  readonly update: (
    place: RecordPlace,
    entryId: string,
    entry: UpdatedWorkTimeEntry,
  ) => Promise<WorkTimeEntry | WorkTimeRefusal>
  readonly voidEntry: (
    place: RecordPlace,
    entryId: string,
    revision: number,
  ) => Promise<WorkTimeEntry | WorkTimeRefusal>
  readonly newKey: () => string
}

export function workTimeSummaryReading(
  api: WorkTimeApi,
  place: RecordPlace,
  enabled: boolean,
): Reading<WorkTimeSummary | null> {
  return {
    kind: 'detail',
    name: ['work-time-summary', place.projectId, place.recordId, enabled],
    staleTime: 0,
    read: (signal) =>
      enabled ? api.summary(place, signal) : Promise.resolve(null),
  }
}
