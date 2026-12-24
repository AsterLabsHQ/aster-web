import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  read,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const scalar = z.union([
  z.string(),
  z.boolean(),
  z.number(),
  z.array(z.string()),
  z.strictObject({ startDate: z.iso.date(), endDate: z.iso.date() }),
])
const fieldValue: z.ZodMiniType<Schemas['FieldValue']> = z.union([
  scalar,
  z.array(z.record(id, scalar)),
])
const recordRevision = z.string().check(z.regex(/^[0-9a-f]{64}$/))
type FormField = Pick<
  Schemas['Field'],
  'id' | 'name' | 'helpText' | 'kind' | 'required' | 'options'
> & {
  formula?: Pick<Schemas['FieldFormula'], 'resultKind'>
}
const field = z.object({
  id,
  name: z.string().check(z.minLength(1)),
  helpText: z.exactOptional(z.string()),
  kind: z.enum([
    'text',
    'rich_text',
    'number',
    'select',
    'boolean',
    'multi_select',
    'tags',
    'percentage',
    'date',
    'date_range',
    'url',
    'member',
    'multi_member',
    'attachment',
    'compound',
    'formula',
  ]),
  required: z.exactOptional(z.boolean()),
  options: z.exactOptional(z.array(z.object({ id, label: z.string() }))),
  formula: z.exactOptional(
    z.object({ resultKind: z.enum(['number', 'text', 'boolean', 'date']) }),
  ),
})
const stepField: z.ZodMiniType<FormField> = field
const formField: z.ZodMiniType<FormField & { readOnly: boolean }> = z.extend(
  field,
  { readOnly: z.boolean() },
)
const transition = z.object({ from: id, to: id })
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
    | 'hasNodeFlow'
    | 'revision'
  > & {
    workflow?: {
      statuses: Pick<Schemas['WorkflowStatus'], 'id' | 'name' | 'category'>[]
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
  hasNodeFlow: z.exactOptional(z.boolean()),
  workflow: z.exactOptional(
    z.object({
      statuses: z.array(
        z.object({
          id,
          name: z.string().check(z.minLength(1)),
          category: z.enum(['todo', 'in_progress', 'done']),
        }),
      ),
      transitions: z.array(transition),
    }),
  ),
  flowTransitions: z.exactOptional(
    z.array(
      z.extend(transition, {
        form: z.exactOptional(
          z.object({ name: z.string(), fields: z.array(stepField) }),
        ),
      }),
    ),
  ),
  revision: recordRevision,
})
const recordForm = z.object({ typeId: id, fields: z.array(formField) })
// The form of an item that does not exist yet.
const requiredWhen = z.exactOptional(
  z.object({ fieldId: id, equals: z.union([z.boolean(), z.string()]) }),
)
const createForm: z.ZodMiniType<
  Pick<Schemas['RecordForm'], 'configRevision' | 'conditionValues'> & {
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
        kind: z.exactOptional(z.enum(['member', 'application', 'system'])),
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
const changedValues = z.record(id, z.nullable(fieldValue))
const owners = z.array(id).check(z.maxLength(50))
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
  >
> = z.strictObject({
  revision: recordRevision,
  title: z.exactOptional(changedTitle),
  status: z.exactOptional(id),
  values: z.exactOptional(changedValues),
  transitionValues: z.exactOptional(changedValues),
  schedule: z.exactOptional(schedule),
  assigneeIds: z.exactOptional(owners),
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
  >
> = z.strictObject({
  typeId: id,
  expectedConfigRevision: z.int().check(z.positive()),
  title: changedTitle,
  values: z.exactOptional(changedValues),
  schedule: z.exactOptional(schedule),
  assigneeIds: z.exactOptional(owners),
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
