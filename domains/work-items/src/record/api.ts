import type { TagProps } from '@aster/ui'
import type { ComposerMessage } from '@aster/editor'
import type { RecordFile } from '../files/api'
import type { CancellationSignal, NumberFormat } from '@aster/platform'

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
  // Its nodes move the status forward.
  readonly hasNodeFlow?: boolean
  readonly workflowId?: string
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
  readonly statusCategory: RecordWorkflow['statuses'][number]['category']
  readonly statusColor?: string
  readonly actions: {
    readonly update: boolean
    readonly batchUpdate: boolean
    readonly transition: boolean
  }
  readonly writableFieldIds: readonly string[]
  readonly batchAllowed: boolean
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
type Days = { startDate: string; endDate: string }

export type RecordComment = {
  readonly id: string
  readonly body: string
  // Nobody, once the comment is deleted.
  readonly authorMemberId?: string
  readonly revision: number
  readonly createdAt: string
  readonly updatedAt: string
  // The comment that this one answers. Only that one counts its replies.
  readonly parentCommentId?: string
  readonly replyCount?: number
  // The newest of them, the oldest first.
  readonly latestReplies?: readonly RecordComment[]
  // What this person may do with it. Without them: nothing.
  readonly actions?: readonly ('update' | 'delete')[]
  // It is gone, and only its replies are left.
  readonly deleted?: true
  readonly reactions: readonly RecordReaction[]
  readonly files: readonly RecordFile[]
}
export type ReactionKey =
  | 'thumbs_up'
  | 'thumbs_down'
  | 'heart'
  | 'laugh'
  | 'celebrate'
  | 'confused'
  | 'eyes'
  | 'rocket'
export type RecordReaction = {
  readonly key: ReactionKey
  readonly count: number
  readonly reactedByMe: boolean
  // The first of them.
  readonly memberIds: readonly string[]
}
export type RecordComments = {
  // Those that start a thread have the newest first, replies the oldest.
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
  // Another field of the item decides that nobody can change this one now.
  | 'closed'
  | 'invalid'
  | 'gone'
  | 'failed'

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

export type RecordsApi = {
  // A step needs the item's pinned form, which is absent from list rows.
  readonly readStep: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<RecordSnapshot | null>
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
  // `null`: it does not exist or this person cannot see it.
  readonly read: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<RecordRead>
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
  // Without a comment that they answer: those that start a thread.
  readonly listComments: (
    place: RecordPlace,
    parent: string | undefined,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<RecordComments>
  // A key of its own for each new thing. Sending it again adds no second one.
  readonly newKey: () => string
  readonly addComment: (
    place: RecordPlace,
    key: string,
    message: ComposerMessage & { readonly files: readonly RecordFile[] },
    parent: string | undefined,
  ) => Promise<RecordComment | RecordRefusal>
  readonly correctComment: (
    place: RecordPlace,
    comment: Pick<RecordComment, 'id' | 'revision'>,
    message: ComposerMessage,
  ) => Promise<RecordComment | RecordRefusal>
  readonly deleteComment: (
    place: RecordPlace,
    comment: Pick<RecordComment, 'id' | 'revision'>,
  ) => Promise<RecordRefusal | undefined>
  // Answers with all reactions of the comment.
  readonly react: (
    place: RecordPlace,
    commentId: string,
    key: ReactionKey,
    on: boolean,
  ) => Promise<readonly RecordReaction[] | RecordRefusal>
}

export type LifecycleRefusal =
  | 'moved'
  | 'stale'
  | 'forbidden'
  | 'gone'
  | 'invalid'
  | 'failed'
  | 'children'
  | 'successor'
  | 'completed'
  | 'archiveBlocked'
  | 'unarchiveBlocked'
  | 'deleteBlocked'
  | 'restoreBlocked'
  | 'terminationBlocked'
  | 'frozen'
  | 'terminated'
  | 'archived'

type Revision = { readonly revision: string }
type Change<Input = Revision> = (
  place: RecordPlace,
  input: Input,
) => Promise<RecordSnapshot | LifecycleRefusal>

export type LifecycleApi = {
  readonly archive: Change
  readonly unarchive: Change
  readonly freeze: Change<Revision & { readonly note?: string }>
  readonly unfreeze: Change
  readonly terminate: Change<
    Revision & { readonly reasonId?: string; readonly note?: string }
  >
  readonly resume: Change
  readonly delete: (
    place: RecordPlace,
    revision: string,
  ) => Promise<undefined | LifecycleRefusal>
  // Only visible, recoverable entries carry a revision for undo.
  readonly tombstone: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<Revision | null>
  readonly recover: (
    place: RecordPlace,
    revision: string,
  ) => Promise<Revision | LifecycleRefusal>
  readonly follow: (
    place: RecordPlace,
    followed: boolean,
  ) => Promise<undefined | LifecycleRefusal>
  readonly followers: (
    place: RecordPlace,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<{
    readonly items: readonly {
      readonly memberId: string
      readonly name: string
      readonly followedAt: string
    }[]
    readonly nextCursor?: string
  }>
  readonly reasons: (
    projectId: string,
    typeId: string,
    signal: CancellationSignal,
  ) => Promise<readonly TerminationReason[]>
  readonly copyLink: (href: string) => Promise<boolean>
}
