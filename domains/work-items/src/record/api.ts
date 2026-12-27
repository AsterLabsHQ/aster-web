import type { ComposerMessage } from '@aster/editor'
import type { RecordFile } from '../files/api'
import type { CancellationSignal } from '@aster/platform'
import type {
  RecordPlace,
  RecordChange,
  RecordSnapshot,
  RecordMember,
  RecordCreateForm,
  NewRecord,
  RecordRead,
  RecordRefusal,
  TerminationReason,
} from './shape'
export type {
  RecordPlace,
  FieldCondition,
  FieldRules,
  RecordField,
  RecordType,
  RecordRole,
  RoleAssignments,
  RecordSchedule,
  TerminationReason,
  RecordSnapshot,
  RecordMember,
  RecordDetail,
  RecordRead,
  RecordCreateForm,
  NewRecord,
  RecordChange,
  RecordRefusal,
} from './shape'
export type {
  RecordRow,
  RecordSelector,
  RecordCondition,
  RecordFilter,
  RecordSortKey,
  RecordSort,
  RecordQuestion,
  RecordGroupBy,
  RecordLaneBy,
  RecordGroup,
  RecordGroups,
  RecordPlacement,
  RecordPart,
  RecordEdit,
  RecordListApi,
} from './list-api'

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
