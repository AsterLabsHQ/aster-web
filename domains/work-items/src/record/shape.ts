import type { NumberFormat } from '@aster/platform'
import type { TagProps } from '@aster/ui'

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

// Another field decides something once it has the value.
export type FieldCondition = {
  readonly fieldId: string
  readonly equals: boolean | string
}
export type FieldRules = {
  readonly requiredWhen?: FieldCondition
  readonly visibleWhen?: FieldCondition
  readonly readOnlyWhen?: FieldCondition
}
// Values of fields that conditions name, also of those that are not in the form.
type ConditionValues = Readonly<Record<string, boolean | string>>

// A field as this person may use it on this item.
export type RecordField = {
  readonly id: string
  readonly name: string
  readonly kind: RecordFieldKind
  readonly numberFormat?: NumberFormat
  readonly required?: boolean
  readonly readOnly: boolean
  readonly options?: readonly {
    readonly id: string
    readonly label: string
    readonly color?: string
    readonly disabled?: boolean
    readonly parentId?: string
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
  readonly fields: readonly Omit<RecordField, 'readOnly'>[]
  readonly workflow?: RecordWorkflow
  // People can plan its items into sprints.
  readonly inSprints?: boolean
}

type RecordWorkflow = {
  readonly statuses: readonly {
    readonly id: string
    readonly name: string
    readonly category: 'todo' | 'in_progress' | 'done'
    readonly color?: TagProps['hue']
  }[]
  readonly transitions: readonly RecordTransition[]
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

type RecordPause = {
  readonly at: string
  readonly memberId?: string
  readonly note?: string
}

export type TerminationReason = {
  readonly id: string
  readonly name: string
  readonly disabled?: boolean
}

type MoveReference = RecordPlace & {
  readonly title: string
  readonly displayCode?: string
}

export type RecordSnapshot = {
  readonly movedFrom?: MoveReference
  readonly movedTo?: MoveReference
  readonly id: string
  readonly displayCode?: string
  readonly typeId: string
  readonly title: string
  readonly status: string
  // Null when read without a color. Answers to changes omit the color entirely.
  readonly statusColor?: string | null
  // By field. A field without a value, or one that this person may not see, has none.
  readonly values: Readonly<Record<string, unknown>>
  readonly schedule?: RecordSchedule
  readonly sprintId?: string
  // People can still read it, but only restore or delete it.
  // A successful step can archive the item in the same write.
  readonly archivedAt?: string
  readonly freeze?: RecordPause
  readonly termination?: RecordPause & { readonly reasonId?: string }
  readonly assigneeIds: readonly string[]
  readonly roleDefinitions?: readonly RecordRole[]
  readonly roleAssignments?: RoleAssignments
  readonly workflowId?: string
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
  readonly publishedWorkflow?: {
    readonly id: string
    readonly statuses: RecordWorkflow['statuses']
  }
  readonly followed: boolean
  readonly followerCount: number
  readonly lifecycleActions: readonly (
    | 'archive'
    | 'unarchive'
    | 'delete'
    | 'changeType'
    | 'terminate'
    | 'resume'
    | 'freeze'
    | 'unfreeze'
  )[]
  readonly fields: readonly (RecordField & FieldRules)[]
  readonly conditionValues?: ConditionValues
  readonly members: readonly RecordMember[]
  // This person decides who has which role.
  readonly canAssignRoles: boolean
  // The tabs of the page, with their groups of fields.
  readonly layout?: readonly RecordTab[]
}

// `null`: it does not exist, or this person cannot see it.
export type RecordRead = RecordDetail | null

// What a person fills in for a new item, with what the project suggests.
export type RecordCreateForm = {
  // The version of the project's types that the form knows.
  readonly configRevision: number
  readonly fields: readonly (RecordField &
    FieldRules & { readonly defaultValue?: unknown })[]
  readonly conditionValues?: ConditionValues
  readonly crossSpaceFields?: readonly {
    readonly name: string
    readonly required: boolean
  }[]
  readonly businessLine?: {
    readonly createMode: 'optional' | 'required' | 'hidden'
    readonly options: readonly {
      readonly id: string
      readonly name: string
      readonly parentId?: string
    }[]
    readonly directoryRevision: number
    readonly assignmentOnly?: true
    readonly defaultIssue?:
      'business_line_default_unavailable' | 'business_line_default_ambiguous'
    readonly defaultBusinessLineId?: string
    readonly requiredWhen?: FieldCondition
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
  > & {
    readonly expectedBusinessLineDirectoryRevision?: number
    readonly businessLineId?: string
    readonly skipBusinessLineDefault?: true
  }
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
export type Days = { startDate: string; endDate: string }

export type RecordRefusal =
  // Somebody else changed it since it was read.
  | 'stale'
  | 'forbidden'
  // It asks for more than the new value.
  | 'incomplete'
  // Another field of the item decides that nobody can change this one now.
  | 'closed'
  | 'invalid'
  | 'gone'
  | 'failed'
