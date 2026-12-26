import * as z from 'zod/mini'
import {
  changedValues,
  field,
  fieldValue,
  optionColor,
  type FormField,
} from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  read,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const recordRevision = z.string().check(z.regex(/^[0-9a-f]{64}$/))
const formField: z.ZodMiniType<FormField & { readOnly: boolean }> = z.extend(
  field,
  { readOnly: z.boolean() },
)
const transition = z.object({ from: id, to: id })
const roleDefinitions = z.exactOptional(
  z.array(
    z.object({
      id,
      name: z.string().check(z.minLength(1)),
      multiple: z.exactOptional(z.boolean()),
    }),
  ),
)
type Roles = {
  roleDefinitions?: (Pick<Schemas['ProjectRoleDefinition'], 'id' | 'name'> &
    Partial<Pick<Schemas['ProjectRoleDefinition'], 'multiple'>>)[]
}
const people = z.array(id).check(z.maxLength(50))
const roleAssignments = z.exactOptional(z.record(id, people))
const record: z.ZodMiniType<
  Pick<
    Schemas['WorkItemSnapshot'],
    | 'id'
    | 'displayCode'
    | 'typeId'
    | 'title'
    | 'status'
    | 'values'
    | 'schedule'
    | 'assigneeIds'
    | 'roleAssignments'
    | 'hasNodeFlow'
    | 'revision'
  > &
    Roles & {
      workflow?: {
        statuses: (Pick<
          Schemas['WorkflowStatus'],
          'id' | 'name' | 'category'
        > & {
          color?: string
        })[]
        transitions: Schemas['WorkflowTransition'][]
      }
      flowTransitions?: (Schemas['WorkflowTransition'] & {
        form?: { name: string; fields: FormField[] }
      })[]
    }
> = z.object({
  id: recordId,
  displayCode: z.exactOptional(z.string().check(z.minLength(1))),
  typeId: id,
  title: z.string().check(z.minLength(1)),
  status: id,
  values: z.record(id, fieldValue),
  schedule: z.exactOptional(
    z.object({
      startDate: z.exactOptional(z.iso.date()),
      dueDate: z.exactOptional(z.iso.date()),
      estimateMinutes: z.exactOptional(z.int().check(z.nonnegative())),
    }),
  ),
  assigneeIds: z.array(id),
  roleDefinitions,
  roleAssignments,
  hasNodeFlow: z.exactOptional(z.boolean()),
  workflow: z.exactOptional(
    z.object({
      statuses: z.array(
        z.object({
          id,
          name: z.string().check(z.minLength(1)),
          category: z.enum(['todo', 'in_progress', 'done']),
          color: optionColor,
        }),
      ),
      transitions: z.array(transition),
    }),
  ),
  flowTransitions: z.exactOptional(
    z.array(
      z.extend(transition, {
        form: z.exactOptional(
          z.object({ name: z.string(), fields: z.array(field) }),
        ),
      }),
    ),
  ),
  revision: recordRevision,
})
const detailTab: z.ZodMiniType<
  Pick<Schemas['RecordDetailLayout']['tabs'][number], 'id' | 'name' | 'groups'>
> = z.object({
  id,
  name: z.string(),
  groups: z.array(z.object({ id, name: z.string(), fieldIds: z.array(id) })),
})
const recordForm = z.object({
  typeId: id,
  fields: z.array(formField),
  canAssignRoles: z.boolean(),
  detailLayout: z.exactOptional(z.object({ tabs: z.array(detailTab) })),
})
type RoleMode = Schemas['RoleAppearancePolicies'][string]['mode']
// The form of an item that does not exist yet.
const requiredWhen = z.exactOptional(
  z.object({ fieldId: id, equals: z.union([z.boolean(), z.string()]) }),
)
const createForm: z.ZodMiniType<
  Pick<
    Schemas['RecordForm'],
    'configRevision' | 'conditionValues' | 'canAssignRoles' | 'requiredRoleIds'
  > &
    Roles & {
      roleDefaultRules?: { roleId: string }[]
      roleAppearancePolicies?: Record<string, { mode: RoleMode }>
      fields: (FormField & {
        readOnly: boolean
        defaultValue?: Schemas['FieldValue']
        requiredWhen?: Schemas['ProjectFormCondition']
      })[]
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
  conditionValues: z.exactOptional(
    z.record(id, z.union([z.boolean(), z.string()])),
  ),
  fields: z.array(
    z.extend(field, {
      readOnly: z.boolean(),
      defaultValue: z.exactOptional(fieldValue),
      requiredWhen,
    }),
  ),
  crossSpaceFields: z.exactOptional(
    z.array(z.object({ name: z.string(), required: z.boolean() })),
  ),
  businessLine: z.exactOptional(
    z.object({
      createMode: z.enum(['optional', 'required', 'hidden']),
      defaultBusinessLineId: z.exactOptional(id),
      requiredWhen,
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
const comment: z.ZodMiniType<Schemas['RecordComment']> = z.object({
  id: z.uuid(),
  recordId,
  body: z.string(),
  authorMemberId: z.exactOptional(id),
  revision: z.int().check(z.positive()),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  mentionMemberIds: z.array(id),
})
const commentPage = z.object({
  items: z.array(comment),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})
const historyPage = z.object({
  items: z.array(
    z.object({
      id,
      type: z.string().check(z.minLength(1)),
      occurredAt: z.iso.datetime({ offset: true }),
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
    }),
  ),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})
const schedule = z.strictObject({
  startDate: z.exactOptional(z.iso.date()),
  dueDate: z.exactOptional(z.iso.date()),
  estimateMinutes: z.exactOptional(z.int().check(z.gte(0), z.lte(525_600))),
})
const changedTitle = z.string().check(z.minLength(1), z.maxLength(200))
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
> = z.strictObject({
  revision: recordRevision,
  title: z.exactOptional(changedTitle),
  status: z.exactOptional(id),
  values: z.exactOptional(changedValues),
  transitionValues: z.exactOptional(changedValues),
  schedule: z.exactOptional(schedule),
  assigneeIds: z.exactOptional(people),
  roleAssignments,
})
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
  assigneeIds: z.exactOptional(people),
  roleAssignments,
})
const commentText = {
  body: z.string().check(z.trim(), z.minLength(1)),
  mentionMemberIds: z.exactOptional(z.array(id).check(z.maxLength(20))),
}
const newComment: z.ZodMiniType<Body<'createRecordComment'>> =
  z.strictObject(commentText)
const correctedComment: z.ZodMiniType<Body<'updateRecordComment'>> =
  z.strictObject({ ...commentText, revision: z.int().check(z.positive()) })
const recordPath = '/open/v1/projects/{projectId}/records/{recordId}'
const conflicts = { stale_revision: 'diff' } as const
type RecordParams = { projectId: string; recordId: string }

const registry: Registry = [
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
    { ...read(recordPath + '/comments'), query: ['cursor'] },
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
      ...send('PATCH', recordPath + '/comments/{commentId}', correctedComment),
      preconditions: ['commentRevision'],
      conflicts,
    },
  ],
]

export function connectRecords(token: Token) {
  const request = createTransport(registry, token)
  return {
    readRecord: async (params: RecordParams, signal: Cancellation) => {
      const { value } = await request('getRecord', { params, signal })
      return record.parse(value)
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
      return record.parse(value)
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
    listComments: async (
      params: RecordParams,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordComments', {
        params,
        query: cursor === undefined ? {} : { cursor },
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
      params: RecordParams & { commentId: string },
      body: Body<'updateRecordComment'>,
    ) => {
      const { value } = await request('updateRecordComment', { params, body })
      return comment.parse(value)
    },
  }
}
