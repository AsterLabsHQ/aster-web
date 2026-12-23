import type { ComposerMessage } from '@aster/editor'
import type { CancellationSignal } from '@aster/platform'

export type RecordPlace = {
  readonly projectId: string
  readonly recordId: string
}

type RecordFieldKind =
  | 'text'
  | 'rich_text'
  | 'number'
  | 'select'
  | 'boolean'
  | 'multi_select'
  | 'tags'
  | 'percentage'
  | 'date'
  | 'date_range'
  | 'url'
  | 'member'
  | 'multi_member'
  | 'attachment'
  | 'compound'
  | 'formula'

// A field as this person may use it on this item.
export type RecordField = {
  readonly id: string
  readonly name: string
  readonly kind: RecordFieldKind
  readonly required?: boolean
  readonly readOnly: boolean
  readonly options?: readonly { readonly id: string; readonly label: string }[]
  readonly formula?: {
    readonly resultKind: 'number' | 'boolean' | 'text' | 'date'
  }
}

export type RecordType = {
  readonly id: string
  readonly name: string
  readonly isTask: boolean
  // The fields that hold the schedule of a type that is no task.
  readonly overallSchedule?: {
    readonly dateRangeFieldId: string
    // In minutes.
    readonly estimateFieldId: string
  }
}

// Days as `YYYY-MM-DD`.
export type RecordSchedule = {
  readonly startDate?: string
  readonly dueDate?: string
  readonly estimateMinutes?: number
}

export type RecordSnapshot = {
  readonly id: string
  readonly displayCode?: string
  readonly typeId: string
  readonly title: string
  readonly status: string
  // By field. A field without a value, or one that this person may not see, has none.
  readonly values: Readonly<Record<string, unknown>>
  readonly schedule?: RecordSchedule
  readonly assigneeIds: readonly string[]
  // Its nodes move the status forward.
  readonly hasNodeFlow?: boolean
  readonly workflow?: {
    readonly statuses: readonly {
      readonly id: string
      readonly name: string
      readonly category: 'todo' | 'in_progress' | 'done'
    }[]
    readonly transitions: readonly RecordTransition[]
  }
  // The same steps, with what a person fills in on the way.
  readonly flowTransitions?: readonly (RecordTransition & {
    readonly form?: {
      readonly name: string
      readonly fields: readonly Omit<RecordField, 'readOnly'>[]
    }
  })[]
  readonly revision: string
}

type RecordTransition = { readonly from: string; readonly to: string }

export type RecordMember = { readonly id: string; readonly name: string }

export type RecordDetail = {
  readonly record: RecordSnapshot
  readonly fields: readonly RecordField[]
  readonly members: readonly RecordMember[]
}

export type RecordChange = {
  title?: string
  status?: string
  // `null` empties a field.
  values?: RawValues
  // Those of the form that belongs to the step to the new status.
  transitionValues?: RawValues
  schedule?: { startDate?: string; dueDate?: string; estimateMinutes?: number }
  assigneeIds?: string[]
}
type RawValues = Record<
  string,
  string | number | boolean | string[] | Days | null
>
type Days = { startDate: string; endDate: string }

export type RecordComment = {
  readonly id: string
  readonly body: string
  readonly authorMemberId?: string
  readonly revision: number
  readonly createdAt: string
  readonly updatedAt: string
}
type RecordComments = {
  // The newest first.
  readonly items: readonly RecordComment[]
  readonly nextCursor?: string
}

// Something that happened to the item.
export type RecordEvent = {
  readonly id: string
  readonly type: string
  readonly occurredAt: string
  readonly actor: {
    readonly id: string
    readonly name: string
    readonly kind?: 'member' | 'application' | 'system'
  }
  readonly data: Readonly<Record<string, unknown>>
  readonly changes?: readonly {
    readonly field: string
    readonly fieldId?: string
    readonly before?: unknown
    readonly after?: unknown
  }[]
}
type RecordHistory = {
  // The newest first.
  readonly items: readonly RecordEvent[]
  readonly nextCursor?: string
}

export type RecordRefusal =
  // Somebody else changed it since it was read.
  | 'stale'
  | 'forbidden'
  // It asks for more than the new value.
  | 'incomplete'
  | 'invalid'
  | 'gone'
  | 'failed'

export type RecordsApi = {
  // `null`: it does not exist, is in the archive, or this person cannot see it.
  readonly read: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<RecordDetail | null>
  readonly change: (
    place: RecordPlace,
    revision: string,
    change: RecordChange,
  ) => Promise<RecordSnapshot | RecordRefusal>
  readonly listHistory: (
    place: RecordPlace,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<RecordHistory>
  readonly listComments: (
    place: RecordPlace,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<RecordComments>
  // A key of its own for each comment. Sending it again adds no second one.
  readonly newKey: () => string
  readonly addComment: (
    place: RecordPlace,
    key: string,
    message: ComposerMessage,
  ) => Promise<RecordComment | RecordRefusal>
  readonly correctComment: (
    place: RecordPlace,
    comment: Pick<RecordComment, 'id' | 'revision'>,
    message: ComposerMessage,
  ) => Promise<RecordComment | RecordRefusal>
}
