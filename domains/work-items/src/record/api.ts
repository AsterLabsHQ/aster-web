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
  readonly fields: readonly Omit<RecordField, 'readOnly'>[]
  readonly workflow?: RecordWorkflow
}

type RecordWorkflow = {
  readonly statuses: readonly {
    readonly id: string
    readonly name: string
    readonly category: 'todo' | 'in_progress' | 'done'
  }[]
  readonly transitions: readonly RecordTransition[]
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
  readonly workflow?: RecordWorkflow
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

// An item as a list shows it.
export type RecordRow = Pick<
  RecordSnapshot,
  | 'id'
  | 'displayCode'
  | 'typeId'
  | 'title'
  | 'status'
  | 'values'
  | 'assigneeIds'
  | 'revision'
> & {
  readonly canEdit: boolean
  // The workflow of its type is another one by now. It keeps its own.
  readonly hasNewWorkflowVersion?: boolean
}

export type RecordCondition = {
  readonly fieldId: string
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
        'title' | 'number' | 'status' | 'start_date' | 'due_date'
    }
type RecordSort = RecordSortKey & { readonly direction: 'asc' | 'desc' }

// The items of a type that a list shows, and their order.
export type RecordQuestion = {
  readonly projectId: string
  readonly typeId: string
  // `''`: every item.
  readonly search: string
  readonly filter: RecordFilter | undefined
  // Up to three. Without one the newest item comes first.
  readonly sorts: RecordSort[]
}

export type RecordPart = {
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
  readonly change: Omit<RecordChange, 'transitionValues'>
}

export type RecordMember = { readonly id: string; readonly name: string }

export type RecordDetail = {
  readonly record: RecordSnapshot
  readonly fields: readonly RecordField[]
  readonly members: readonly RecordMember[]
}

// Another field asks for something once it has the value.
type RequiredWhen = {
  readonly fieldId: string
  readonly equals: boolean | string
}

// What a person fills in for a new item, with what the project suggests.
export type RecordCreateForm = {
  // The version of the project's types that the form knows.
  readonly configRevision: number
  readonly fields: readonly (RecordField & {
    readonly defaultValue?: unknown
    readonly requiredWhen?: RequiredWhen
  })[]
  // Values of fields that conditions name, also of those that are not in the form.
  readonly conditionValues?: Readonly<Record<string, boolean | string>>
  readonly crossSpaceFields?: readonly {
    readonly name: string
    readonly required: boolean
  }[]
  readonly businessLine?: {
    readonly createMode: 'optional' | 'required' | 'hidden'
    readonly defaultBusinessLineId?: string
    readonly requiredWhen?: RequiredWhen
  }
}
export type NewRecord = {
  readonly typeId: string
  readonly configRevision: number
  readonly title: string
  // `null` keeps a field empty that the project would fill.
  readonly change: Pick<RecordChange, 'values' | 'schedule' | 'assigneeIds'>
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

// What the list of a project asks for besides.
export type RecordListApi = {
  // A part of a long answer, from the item at `offset`.
  readonly query: (
    question: RecordQuestion,
    window: { readonly offset: number; readonly limit: number },
    signal: CancellationSignal,
  ) => Promise<RecordPart>
  // Where the item stands in the answer, from 0. `null`: it does not belong to it.
  readonly locate: (
    question: RecordQuestion,
    recordId: string,
    signal: CancellationSignal,
  ) => Promise<number | null>
  // Changes all of them or none. The answer has the new revisions.
  readonly changeAll: (
    projectId: string,
    configRevision: number,
    edits: readonly RecordEdit[],
  ) => Promise<
    | readonly { readonly id: string; readonly revision: string }[]
    | RecordRefusal
  >
}

export type RecordsApi = {
  readonly members: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<readonly RecordMember[]>
  readonly readCreateForm: (
    projectId: string,
    typeId: string,
    signal: CancellationSignal,
  ) => Promise<RecordCreateForm>
  // The same key with the same item never creates a second one.
  readonly create: (
    projectId: string,
    key: string,
    item: NewRecord,
  ) => Promise<RecordSnapshot | RecordRefusal>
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
  // A key of its own for each new thing. Sending it again adds no second one.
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
