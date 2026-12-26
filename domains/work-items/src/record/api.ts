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
  readonly options?: readonly {
    readonly id: string
    readonly label: string
    readonly color?: string
  }[]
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

// Who somebody is for an item, such as its reviewer.
export type RecordRole = {
  readonly id: string
  readonly name: string
  // Several people can have it.
  readonly multiple?: boolean
}
// The people, by role.
export type RoleAssignments = Readonly<Record<string, readonly string[]>>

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
  readonly roleDefinitions?: readonly RecordRole[]
  readonly roleAssignments?: RoleAssignments
  // Its nodes move the status forward.
  readonly hasNodeFlow?: boolean
  readonly workflow?: {
    readonly statuses: readonly {
      readonly id: string
      readonly name: string
      readonly category: 'todo' | 'in_progress' | 'done'
      readonly color?: string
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

export type RecordMember = {
  readonly id: string
  readonly name: string
  readonly kind: string
}

type RecordTab = {
  readonly id: string
  readonly name: string
  readonly groups: readonly {
    readonly id: string
    readonly name: string
    readonly fieldIds: readonly string[]
  }[]
}

export type RecordDetail = {
  readonly record: RecordSnapshot
  readonly fields: readonly RecordField[]
  readonly members: readonly RecordMember[]
  // This person decides who has which role.
  readonly canAssignRoles: boolean
  // The tabs of the page, with their groups of fields.
  readonly layout?: readonly RecordTab[]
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
  // Only somebody who can assign roles gets to know them.
  readonly canAssignRoles: boolean
  readonly roleDefinitions?: readonly RecordRole[]
  // A new item needs somebody for each of them.
  readonly requiredRoleIds: readonly string[]
  // The project finds the people for these by itself.
  readonly roleDefaultRules?: readonly { readonly roleId: string }[]
  // When an item has the role. Without a policy it always does.
  readonly roleAppearancePolicies?: Readonly<
    Record<string, { readonly mode: 'always' | 'manual' | 'conditional' }>
  >
}
export type NewRecord = {
  readonly typeId: string
  readonly configRevision: number
  readonly title: string
  // `null` keeps a field empty that the project would fill.
  readonly change: Pick<
    RecordChange,
    'values' | 'schedule' | 'assigneeIds' | 'roleAssignments'
  >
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
  // All roles at once.
  roleAssignments?: Record<string, string[]>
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
    readonly kind?: string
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
