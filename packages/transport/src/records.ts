import * as z from 'zod/mini'
import {
  changedTitle,
  changedValues,
  conflicts,
  distinct,
  field,
  fieldValue,
  lifecycleGrants,
  owners,
  previewHash,
  recordRevision,
  schedule,
  statusCategory,
  statusColor,
  type FormField,
} from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  json,
  moment,
  read,
  recordId,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import {
  record,
  recordPath,
  requestedRecord,
  roleAssignments,
  roleDefinitions,
  type RecordParams,
  type Roles,
} from './record-snapshot'

export { connectLifecycle } from './record-lifecycle'

// Another field decides about this one.
const condition = z.exactOptional(
  z.object({ fieldId: id, equals: z.union([z.boolean(), z.string()]) }),
)
const conditionValues = z.exactOptional(
  z.record(id, z.union([z.boolean(), z.string()])),
)
const formParts = {
  readOnly: z.boolean(),
  requiredWhen: condition,
  visibleWhen: condition,
  readOnlyWhen: condition,
}
type ServerField = FormField & { readOnly: boolean } & Pick<
    Schemas['RecordForm']['fields'][number],
    'requiredWhen' | 'visibleWhen' | 'readOnlyWhen'
  >
const formField: z.ZodMiniType<ServerField> = z.extend(field, formParts)
const detailTab: z.ZodMiniType<
  Pick<Schemas['RecordDetailLayout']['tabs'][number], 'id' | 'name' | 'groups'>
> = z.object({
  id,
  name: z.string(),
  groups: z.array(z.object({ id, name: z.string(), fieldIds: z.array(id) })),
})
const lifecycleActions: z.ZodMiniType<
  NonNullable<Schemas['RecordForm']['lifecycleActions']>
> = z.array(z.enum(lifecycleGrants)).check(z.refine(distinct))
const recordForm = z.object({
  typeId: id,
  recordRevision,
  fields: z.array(formField),
  conditionValues,
  canAssignRoles: z.boolean(),
  // Always supplied on detail forms for member sessions.
  followed: z.boolean(),
  followerCount: z.int().check(z.nonnegative()),
  lifecycleActions,
  detailLayout: z.exactOptional(z.object({ tabs: z.array(detailTab) })),
})

type RoleMode = Schemas['RoleAppearancePolicies'][string]['mode']
// The form of an item that does not exist yet.
const createForm: z.ZodMiniType<
  Pick<
    Schemas['RecordForm'],
    'configRevision' | 'conditionValues' | 'canAssignRoles' | 'requiredRoleIds'
  > &
    Roles & {
      roleDefaultRules?: { roleId: string }[]
      roleAppearancePolicies?: Record<string, { mode: RoleMode }>
      fields: (ServerField & { defaultValue?: Schemas['FieldValue'] })[]
      crossSpaceFields?: Pick<
        Schemas['RecordCrossSpaceField'],
        'name' | 'required'
      >[]
      businessLine?: Pick<
        Schemas['RecordBusinessLineCreateForm'],
        'createMode' | 'defaultBusinessLineId' | 'requiredWhen'
      >
    }
> = z.object({
  configRevision: z.int().check(z.positive()),
  conditionValues,
  fields: z.array(
    z.extend(field, {
      ...formParts,
      defaultValue: z.exactOptional(fieldValue),
    }),
  ),
  crossSpaceFields: z.exactOptional(
    z.array(z.object({ name: z.string(), required: z.boolean() })),
  ),
  businessLine: z.exactOptional(
    z.object({
      createMode: z.enum(['optional', 'required', 'hidden']),
      defaultBusinessLineId: z.exactOptional(id),
      requiredWhen: condition,
    }),
  ),
  canAssignRoles: z.boolean(),
  roleDefinitions,
  requiredRoleIds: z.array(id),
  roleDefaultRules: z.exactOptional(z.array(z.object({ roleId: id }))),
  roleAppearancePolicies: z.exactOptional(
    z.record(
      id,
      z.object({ mode: z.enum(['always', 'manual', 'conditional']) }),
    ),
  ),
})
const count = z.int().check(z.nonnegative())
const reaction: z.ZodMiniType<Schemas['RecordCommentReaction']> = z.object({
  key: z.enum([
    'thumbs_up',
    'thumbs_down',
    'heart',
    'laugh',
    'celebrate',
    'confused',
    'eyes',
    'rocket',
  ]),
  count: z.int().check(z.positive()),
  reactedByMe: z.boolean(),
  memberIds: z.array(id),
})
const reactions = z.object({ reactions: z.array(reaction) })
const commentParts = {
  id: z.uuid(),
  recordId,
  body: z.string(),
  authorMemberId: z.exactOptional(id),
  revision: z.int().check(z.positive()),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  mentionMemberIds: z.array(id),
  parentCommentId: z.exactOptional(z.uuid()),
  replyCount: z.exactOptional(count),
  deleted: z.exactOptional(z.literal(true)),
  files: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      size: z.int().check(z.positive()),
      contentType: z.string(),
    }),
  ),
  reactions: z.array(reaction),
  // What this person may do with it. Only answers to a reading say so.
  actions: z.exactOptional(z.array(z.enum(['update', 'delete']))),
}
const comment: z.ZodMiniType<Schemas['RecordComment']> = z.object({
  ...commentParts,
  latestReplies: z.exactOptional(z.array(z.object(commentParts))),
})
const commentPage = z.object({
  items: z.array(comment),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})
const historyEntry = z.object({
  id,
  type: displayKind,
  occurredAt: moment,
  actor: z.object({
    id: z.string(),
    name: z.string(),
    kind: z.exactOptional(displayKind),
  }),
  data: z.record(z.string(), z.unknown()),
  changes: z.exactOptional(
    z.array(
      z.object({
        field: z.string().check(z.minLength(1)),
        fieldId: z.exactOptional(id),
        // The opinion of a review is an object of its own.
        before: z.unknown(),
        after: z.unknown(),
      }),
    ),
  ),
})
const historyPage = z.object({
  items: z.array(historyEntry),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})
const recordChange: z.ZodMiniType<
  Pick<
    Body<'updateRecord'>,
    | 'revision'
    | 'title'
    | 'status'
    | 'values'
    | 'transitionValues'
    | 'schedule'
    | 'assigneeIds'
    | 'roleAssignments'
  >
> = z
  .strictObject({
    revision: recordRevision,
    title: z.exactOptional(changedTitle),
    status: z.exactOptional(id),
    values: z.exactOptional(changedValues),
    transitionValues: z.exactOptional(changedValues),
    schedule: z.exactOptional(schedule),
    assigneeIds: z.exactOptional(owners),
    roleAssignments,
  })
  .check(
    z.refine(
      (change) =>
        Object.keys(change).length > 1 &&
        (change.status === undefined
          ? change.transitionValues === undefined
          : change.roleAssignments === undefined),
    ),
  )
const newRecord: z.ZodMiniType<
  Pick<
    Body<'createRecord'>,
    | 'typeId'
    | 'expectedConfigRevision'
    | 'title'
    | 'values'
    | 'schedule'
    | 'assigneeIds'
    | 'roleAssignments'
  >
> = z.strictObject({
  typeId: id,
  expectedConfigRevision: z.int().check(z.positive()),
  title: changedTitle,
  values: z.exactOptional(changedValues),
  schedule: z.exactOptional(schedule),
  assigneeIds: z.exactOptional(owners),
  roleAssignments,
})
const copyInput: z.ZodMiniType<Body<'copyRecord'>> = z.strictObject({
  title: z.exactOptional(changedTitle),
  includeSubtasks: z.exactOptional(z.boolean()),
})
const copyResult = z.object({
  item: record,
  droppedFieldIds: z.array(id).check(z.refine(distinct)),
})
const fieldMappings = z.exactOptional(
  z
    .array(z.strictObject({ sourceFieldId: id, targetFieldId: id }))
    .check(z.maxLength(200)),
)
const changeInput = z.strictObject({
  targetTypeId: id,
  expectedRevision: recordRevision,
  targetWorkflowId: z.exactOptional(id),
  targetStatusId: z.exactOptional(id),
  fieldMappings,
  values: z.exactOptional(
    z
      .record(id, fieldValue)
      .check(z.refine((values) => Object.keys(values).length <= 80)),
  ),
}) satisfies z.ZodMiniType<Body<'previewRecordTypeChange'>>
const changeCommit = z.extend(changeInput, {
  previewHash,
}) satisfies z.ZodMiniType<Body<'changeRecordType'>>
const changeDetails = {
  targetWorkflowId: z.string(),
  targetStatusId: z.string(),
  availableWorkflows: z.array(
    z.object({
      id,
      name: z.string(),
      automatic: z.exactOptional(z.boolean()),
    }),
  ),
  availableStatuses: z.array(
    z
      .strictObject({
        id,
        name: z.string().check(z.minLength(1), z.maxLength(120)),
        category: statusCategory,
        color: statusColor,
        archiveOnEnter: z.exactOptional(z.boolean()),
      })
      .check(
        z.refine(
          (status) =>
            status.archiveOnEnter !== true || status.category === 'done',
        ),
      ),
  ),
  fields: z.array(
    z.object({ sourceFieldId: id, targetFieldId: z.nullable(z.string()) }),
  ),
  missingFieldIds: z.array(id),
  droppedLinks: z.array(
    z.object({ relationId: id, count: z.int().check(z.positive()) }),
  ),
  issues: z.array(z.object({ code: z.string(), message: z.string() })),
}
type Preview = Schemas['RecordTypeChangePreview']
type Status = Schemas['WorkflowStatus']
const changePreview = z.discriminatedUnion('action', [
  z.object({ ...changeDetails, action: z.literal('change'), previewHash }),
  z.object({
    ...changeDetails,
    action: z.literal('blocked'),
    previewHash: z.exactOptional(z.never()),
  }),
]) satisfies z.ZodMiniType<
  Omit<Preview, 'availableStatuses'> & {
    availableStatuses: (Omit<Status, 'archiveOnEnter'> & {
      archiveOnEnter?: boolean
    })[]
  }
>
const moveInput = z.strictObject({
  targetProjectId: id,
  typeId: z.exactOptional(id),
  fieldMapping: fieldMappings,
  optionMapping: z.exactOptional(
    z
      .array(
        z.strictObject({
          sourceFieldId: id,
          sourceOptionId: id,
          targetOptionId: id,
        }),
      )
      .check(z.maxLength(500)),
  ),
  includeComments: z.boolean(),
}) satisfies z.ZodMiniType<Body<'previewRecordMove'>>
const moveCommit = z.extend(moveInput, {
  previewHash,
  revision: recordRevision,
}) satisfies z.ZodMiniType<Body<'moveRecord'>>
const moveDetails = {
  targetType: z.exactOptional(
    z.object({ id, key: z.string(), name: z.string() }),
  ),
  mappedFields: changeDetails.fields,
  droppedFieldIds: z.array(id),
  droppedOptions: z.array(
    z.object({
      sourceFieldId: id,
      targetFieldId: id,
      sourceOptionId: id,
      label: z.exactOptional(z.string()),
    }),
  ),
  missingFieldIds: z.array(id),
  droppedMemberIds: z.array(id),
  staysBehind: z.object({
    relationCount: count,
    workTimeEntryCount: count,
    hasPlan: z.boolean(),
    fileCount: count,
    omittedCommentCount: count,
  }),
  blockers: changeDetails.issues,
}
const movePreview = z.discriminatedUnion('canMove', [
  z.object({ ...moveDetails, canMove: z.literal(true), previewHash }),
  z.object({
    ...moveDetails,
    canMove: z.literal(false),
    previewHash: z.exactOptional(previewHash),
  }),
]) satisfies z.ZodMiniType<Schemas['RecordMovePreview']>
const commentPath = recordPath + '/comments/{commentId}'
const reactionPath = commentPath + '/reactions/{key}'
const commentText = {
  body: z.string().check(z.trim(), z.minLength(1)),
  mentionMemberIds: z.exactOptional(z.array(id).check(z.maxLength(20))),
}
const newComment: z.ZodMiniType<Body<'createRecordComment'>> = z.strictObject({
  ...commentText,
  parentCommentId: z.exactOptional(z.uuid()),
  fileIds: z.exactOptional(z.array(z.uuid()).check(z.maxLength(10))),
})
const correctedComment: z.ZodMiniType<Body<'updateRecordComment'>> =
  z.strictObject({ ...commentText, revision: z.int().check(z.positive()) })

type CommentParams = RecordParams & { commentId: string }
type ReactionParams = CommentParams & {
  key: Schemas['RecordCommentReactionKey']
}

const registry: Registry = [
  [
    'copyRecord',
    {
      ...send('POST', recordPath + ':copy', copyInput),
      statuses: [201],
      idempotency: true,
      conflicts: { idempotency_conflict: 'stop' },
    },
  ],
  [
    'previewRecordTypeChange',
    {
      ...send('POST', recordPath + ':preview-type-change', changeInput),
      conflicts,
    },
  ],
  [
    'changeRecordType',
    {
      ...send('POST', recordPath + ':change-type', changeCommit),
      conflicts: {
        ...conflicts,
        stale_workflow_migration_preview: 'repreview',
      },
    },
  ],
  ['previewRecordMove', send('POST', recordPath + ':preview-move', moveInput)],
  [
    'moveRecord',
    {
      ...send('POST', recordPath + ':move', moveCommit),
      statuses: [201],
      idempotency: true,
      preconditions: ['workItemRevision'],
      conflicts: {
        ...conflicts,
        stale_record_move_preview: 'repreview',
        idempotency_conflict: 'stop',
      },
    },
  ],
  ['getRecord', read(recordPath)],
  ['getRecordDetailForm', read(recordPath + '/detail-form')],
  [
    'getCreateRecordForm',
    read('/open/v1/projects/{projectId}/record-types/{typeId}/create-form'),
  ],
  [
    'createRecord',
    {
      ...send('POST', '/open/v1/projects/{projectId}/records', newRecord),
      statuses: [201],
      idempotency: true,
      preconditions: ['expectedConfigRevision'],
      conflicts: { stale_config_revision: 'diff' },
    },
  ],
  [
    'updateRecord',
    {
      ...send('PATCH', recordPath, recordChange),
      preconditions: ['workItemRevision'],
      conflicts,
    },
  ],
  [
    'listRecordHistory',
    { ...read(recordPath + '/history'), query: ['cursor'] },
  ],
  [
    'listRecordComments',
    {
      ...read(recordPath + '/comments'),
      query: ['cursor', 'limit', 'topLevel', 'parentId'],
    },
  ],
  [
    'createRecordComment',
    {
      ...send('POST', recordPath + '/comments', newComment),
      statuses: [201],
      idempotency: true,
    },
  ],
  [
    'updateRecordComment',
    {
      ...send('PATCH', commentPath, correctedComment),
      preconditions: ['commentRevision'],
      conflicts,
    },
  ],
  [
    'deleteRecordComment',
    { ...remove(commentPath), query: ['revision'], conflicts },
  ],
  [
    'addRecordCommentReaction',
    { ...remove(reactionPath), ...json, method: 'PUT' },
  ],
  ['removeRecordCommentReaction', { ...remove(reactionPath), ...json }],
]

export function connectRecords(token: Token) {
  const request = createTransport(registry, token)
  return {
    copyRecord: async (
      params: RecordParams,
      idempotencyKey: string,
      body: Body<'copyRecord'>,
    ) => {
      const { value } = await request('copyRecord', {
        params,
        idempotencyKey,
        body,
      })
      return copyResult.parse(value)
    },
    previewRecordTypeChange: async (
      params: RecordParams,
      body: Body<'previewRecordTypeChange'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('previewRecordTypeChange', {
        params,
        body,
        signal,
      })
      return changePreview.parse(value)
    },
    changeRecordType: async (
      params: RecordParams,
      body: Body<'changeRecordType'>,
    ) => {
      const { value } = await request('changeRecordType', { params, body })
      return requestedRecord(params, value)
    },
    previewRecordMove: async (
      params: RecordParams,
      body: Body<'previewRecordMove'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('previewRecordMove', {
        params,
        body,
        signal,
      })
      return movePreview.parse(value)
    },
    moveRecord: async (
      params: RecordParams,
      idempotencyKey: string,
      body: Body<'moveRecord'>,
    ) => {
      const { value } = await request('moveRecord', {
        params,
        idempotencyKey,
        body,
      })
      return record.parse(value)
    },
    readRecord: async (params: RecordParams, signal: Cancellation) => {
      const { value } = await request('getRecord', { params, signal })
      return requestedRecord(params, value)
    },
    readRecordForm: async (params: RecordParams, signal: Cancellation) => {
      const { value } = await request('getRecordDetailForm', { params, signal })
      return recordForm.parse(value)
    },
    readCreateForm: async (
      params: { projectId: string; typeId: string },
      signal: Cancellation,
    ) => {
      const { value } = await request('getCreateRecordForm', { params, signal })
      return createForm.parse(value)
    },
    createRecord: async (
      projectId: string,
      idempotencyKey: string,
      body: z.input<typeof newRecord>,
    ) => {
      const { value } = await request('createRecord', {
        params: { projectId },
        idempotencyKey,
        body,
      })
      return record.parse(value)
    },
    changeRecord: async (
      params: RecordParams,
      body: z.input<typeof recordChange>,
    ) => {
      const { value } = await request('updateRecord', { params, body })
      return requestedRecord(params, value)
    },
    listHistory: async (
      params: RecordParams,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordHistory', {
        params,
        query: cursor === undefined ? {} : { cursor },
        signal,
      })
      return historyPage.parse(value)
    },
    // The comments that start a thread, or with `parentId` what answers one of them.
    listComments: async (
      params: RecordParams,
      parentId: string | undefined,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordComments', {
        params,
        query: {
          ...(parentId === undefined
            ? { topLevel: 'true' }
            : { parentId, limit: '100' }),
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      return commentPage.parse(value)
    },
    // The same key sends the same comment again without a second one.
    addComment: async (
      params: RecordParams,
      idempotencyKey: string,
      body: Body<'createRecordComment'>,
    ) => {
      const { value } = await request('createRecordComment', {
        params,
        idempotencyKey,
        body,
      })
      return comment.parse(value)
    },
    correctComment: async (
      params: CommentParams,
      body: Body<'updateRecordComment'>,
    ) => {
      const { value } = await request('updateRecordComment', { params, body })
      return comment.parse(value)
    },
    deleteComment: async (
      params: CommentParams,
      revision: number,
    ): Promise<undefined> => {
      await request('deleteRecordComment', {
        params,
        query: { revision: String(revision) },
      })
    },
    // Both answer with all reactions of the comment.
    addReaction: async (params: ReactionParams) => {
      const { value } = await request('addRecordCommentReaction', { params })
      return reactions.parse(value).reactions
    },
    removeReaction: async (params: ReactionParams) => {
      const { value } = await request('removeRecordCommentReaction', { params })
      return reactions.parse(value).reactions
    },
  }
}
