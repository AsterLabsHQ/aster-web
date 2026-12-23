import { z } from 'zod'
import type { components, operations } from './contract'
import {
  createTransport,
  HttpError,
  type Cancellation,
  type Operation,
} from './index'

type Schemas = components['schemas']
type Body<Id extends keyof operations> = operations[Id] extends {
  requestBody: { content: { 'application/json': infer Json } }
}
  ? Json
  : never

const id = z.string().regex(/^[a-zA-Z0-9_.-]{1,128}$/)
const memberSession: z.ZodType<Schemas['MemberSession']> = z.object({
  tenantId: id,
  memberId: id,
  name: z.string(),
  tenantAdmin: z.boolean(),
  expiresAt: z.string(),
  // It goes into a header.
  csrfToken: z.string().regex(/^[\x21-\x7e]+$/),
})
const invitation: z.ZodType<Schemas['PasswordSetupInvitation']> = z.object({
  tenantName: z.string().min(1),
  memberName: z.string().min(1),
  login: z.string().min(1),
  expiresAt: z.string(),
})

// The answers below hold more than the app reads.
const space: z.ZodType<Pick<Schemas['Space'], 'id' | 'name' | 'iconKey'>> =
  z.object({
    id,
    name: z.string(),
    iconKey: z
      .enum(['', 'building', 'code', 'film', 'layers', 'rocket', 'shapes'])
      .exactOptional(),
  })
const project: z.ZodType<Pick<Schemas['Project'], 'id' | 'name' | 'spaceId'>> =
  z.object({ id, name: z.string(), spaceId: id })
const spaces = z.object({ items: z.array(space) })
const projects = z.object({ items: z.array(project) })
// The server leaves out a default value, which the generated type does not say.
type Module = Pick<
  Schemas['ProjectModule'],
  'id' | 'typeId' | 'name' | 'icon'
> &
  Partial<Pick<Schemas['ProjectModule'], 'hidden'>>
const module: z.ZodType<Module> = z.object({
  id,
  typeId: id,
  name: z.string().min(1),
  icon: z
    .enum(['layers', 'list', 'board', 'box', 'bookmark', 'clipboard'])
    .exactOptional(),
  hidden: z.boolean().exactOptional(),
})
const recordType: z.ZodType<
  Pick<Schemas['RecordType'], 'id' | 'name' | 'isTask' | 'overallSchedule'>
> = z.object({
  id,
  name: z.string().min(1),
  isTask: z.boolean(),
  overallSchedule: z
    .object({
      dateRangeFieldId: id,
      estimateFieldId: id,
      roleIds: z.array(id),
    })
    .exactOptional(),
})
const workspace = z.object({
  project,
  role: z.enum(['admin', 'editor', 'viewer']),
  types: z.array(recordType),
  modules: z.array(module),
})
const projectMember: z.ZodType<Pick<Schemas['ProjectMember'], 'id' | 'name'>> =
  z.object({ id, name: z.string() })
const projectMembers = z.object({ items: z.array(projectMember) })

const scalar = z.union([
  z.string(),
  z.boolean(),
  z.number(),
  z.array(z.string()),
  z.strictObject({ startDate: z.iso.date(), endDate: z.iso.date() }),
])
const fieldValue: z.ZodType<Schemas['FieldValue']> = z.union([
  scalar,
  z.array(z.record(id, scalar)),
])
const recordId = z.uuidv7()
const recordRevision = z.string().regex(/^[0-9a-f]{64}$/)
type FormField = Pick<
  Schemas['Field'],
  'id' | 'name' | 'helpText' | 'kind' | 'required' | 'options'
> & {
  formula?: Pick<Schemas['FieldFormula'], 'resultKind'>
}
const field = z.object({
  id,
  name: z.string().min(1),
  helpText: z.string().exactOptional(),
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
  required: z.boolean().exactOptional(),
  options: z.array(z.object({ id, label: z.string() })).exactOptional(),
  formula: z
    .object({ resultKind: z.enum(['number', 'text', 'boolean', 'date']) })
    .exactOptional(),
})
const stepField: z.ZodType<FormField> = field
const formField: z.ZodType<FormField & { readOnly: boolean }> = field.extend({
  readOnly: z.boolean(),
})
const transition = z.object({ from: id, to: id })
const record: z.ZodType<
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
  displayCode: z.string().min(1).exactOptional(),
  typeId: id,
  title: z.string().min(1),
  status: id,
  values: z.record(id, fieldValue),
  schedule: z
    .object({
      startDate: z.iso.date().exactOptional(),
      dueDate: z.iso.date().exactOptional(),
      estimateMinutes: z.int().nonnegative().exactOptional(),
    })
    .exactOptional(),
  assigneeIds: z.array(id),
  hasNodeFlow: z.boolean().exactOptional(),
  workflow: z
    .object({
      statuses: z.array(
        z.object({
          id,
          name: z.string().min(1),
          category: z.enum(['todo', 'in_progress', 'done']),
        }),
      ),
      transitions: z.array(transition),
    })
    .exactOptional(),
  flowTransitions: z
    .array(
      transition.extend({
        form: z
          .object({ name: z.string(), fields: z.array(stepField) })
          .exactOptional(),
      }),
    )
    .exactOptional(),
  revision: recordRevision,
})
const recordForm = z.object({ typeId: id, fields: z.array(formField) })
const comment: z.ZodType<Schemas['RecordComment']> = z.object({
  id: z.uuid(),
  recordId,
  body: z.string(),
  authorMemberId: id.exactOptional(),
  revision: z.int().positive(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
  mentionMemberIds: z.array(id),
})
const commentPage = z.object({
  items: z.array(comment),
  nextCursor: z.string().min(1).exactOptional(),
})

const historyPage = z.object({
  items: z.array(
    z.object({
      id,
      type: z.string().min(1),
      occurredAt: z.iso.datetime({ offset: true }),
      actor: z.object({
        id: z.string(),
        name: z.string(),
        kind: z.enum(['member', 'application', 'system']).exactOptional(),
      }),
      data: z.record(z.string(), z.unknown()),
      changes: z
        .array(
          z.object({
            field: z.string().min(1),
            fieldId: id.exactOptional(),
            // The opinion of a review is an object of its own.
            before: z.unknown(),
            after: z.unknown(),
          }),
        )
        .exactOptional(),
    }),
  ),
  nextCursor: z.string().min(1).exactOptional(),
})

const recordChange: z.ZodType<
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
  title: z.string().min(1).max(200).exactOptional(),
  status: id.exactOptional(),
  values: z.record(id, fieldValue.nullable()).exactOptional(),
  transitionValues: z.record(id, fieldValue.nullable()).exactOptional(),
  schedule: z
    .strictObject({
      startDate: z.iso.date().exactOptional(),
      dueDate: z.iso.date().exactOptional(),
      estimateMinutes: z.int().min(0).max(525_600).exactOptional(),
    })
    .exactOptional(),
  assigneeIds: z.array(id).max(50).exactOptional(),
})
const commentText = {
  body: z.string().trim().min(1),
  mentionMemberIds: z.array(id).max(20).exactOptional(),
}
const newComment: z.ZodType<Body<'createRecordComment'>> =
  z.strictObject(commentText)
const correctedComment: z.ZodType<Body<'updateRecordComment'>> = z.strictObject(
  { ...commentText, revision: z.int().positive() },
)

const secret = z.string().min(1)
const credentials: z.ZodType<Body<'createPasswordSession'>> = z.strictObject({
  login: z.string().min(1).max(254),
  password: secret,
})
const setupToken: z.ZodType<Body<'inspectPasswordSetup'>> = z.strictObject({
  token: secret,
})
const newPassword: z.ZodType<Body<'completePasswordSetup'>> = z.strictObject({
  token: secret,
  password: secret,
})

const common = {
  browser: true,
  csrf: false,
  timeoutMs: 15_000,
  idempotency: false,
  preconditions: [],
  conflicts: {},
} as const
const nothing = (body: unknown) => body === undefined
const accepts = (schema: z.ZodType) => (body: unknown) =>
  schema.safeParse(body).success
// Each call below reads the value with the schema of its answer.
const json = {
  response: 'json',
  statuses: [200],
  decode: (value: unknown) => value,
} as const
const empty = {
  response: 'empty',
  statuses: [204],
  decode: () => undefined,
} as const

const read = (path: string): Operation => ({
  ...common,
  ...json,
  method: 'GET',
  path,
  validateBody: nothing,
})

const send = (
  method: 'POST' | 'PATCH',
  path: string,
  schema: z.ZodType,
): Operation => ({
  ...common,
  ...json,
  method,
  path,
  csrf: true,
  validateBody: accepts(schema),
})

const session = '/open/v1/auth/session'
const recordPath = '/open/v1/projects/{projectId}/records/{recordId}'
const conflicts = { stale_revision: 'diff' } as const
const registry = new Map<keyof operations, Operation>([
  ['getMemberSession', read(session)],
  [
    'createPasswordSession',
    {
      ...common,
      ...empty,
      method: 'POST',
      path: session,
      validateBody: accepts(credentials),
    },
  ],
  [
    'logoutMemberSession',
    {
      ...common,
      ...empty,
      method: 'DELETE',
      path: session,
      csrf: true,
      validateBody: nothing,
    },
  ],
  [
    'inspectPasswordSetup',
    {
      ...common,
      ...json,
      method: 'POST',
      path: '/open/v1/auth/password-setup:inspect',
      validateBody: accepts(setupToken),
    },
  ],
  [
    'completePasswordSetup',
    {
      ...common,
      ...empty,
      method: 'POST',
      path: '/open/v1/auth/password-setup:complete',
      validateBody: accepts(newPassword),
    },
  ],
  ['listSpaces', read('/open/v1/spaces')],
  ['listProjects', read('/open/v1/projects')],
  ['getProjectWorkspace', read('/open/v1/projects/{projectId}/workspace')],
  ['listProjectMembers', read('/open/v1/projects/{projectId}/members')],
  ['getRecord', read(recordPath)],
  ['getRecordDetailForm', read(recordPath + '/detail-form')],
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
])

type RecordParams = { projectId: string; recordId: string }

// The calls of the public API. The CSRF token of the session stays in here.
export function createApi() {
  let csrf: string | undefined
  const request = createTransport(registry, () => csrf)
  return {
    // `null`: nobody is signed in.
    readSession: async (signal: Cancellation) => {
      try {
        const { value } = await request('getMemberSession', { signal })
        const { tenantId, memberId, name, csrfToken } =
          memberSession.parse(value)
        // A newer reading owns the token once this one is cancelled.
        if (!signal.aborted) csrf = csrfToken
        return { tenantId, memberId, name }
      } catch (error) {
        if (!signal.aborted) csrf = undefined
        if (error instanceof HttpError && error.status === 401) return null
        throw error
      }
    },
    signIn: async (body: Body<'createPasswordSession'>) => {
      await request('createPasswordSession', { body })
    },
    signOut: async () => {
      await request('logoutMemberSession')
      csrf = undefined
    },
    inspectInvitation: async (
      body: Body<'inspectPasswordSetup'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('inspectPasswordSetup', { body, signal })
      return invitation.parse(value)
    },
    setPassword: async (body: Body<'completePasswordSetup'>) => {
      await request('completePasswordSetup', { body })
    },
    listSpaces: async (signal: Cancellation) => {
      const { value } = await request('listSpaces', { signal })
      return spaces.parse(value).items
    },
    listProjects: async (signal: Cancellation) => {
      const { value } = await request('listProjects', { signal })
      return projects.parse(value).items
    },
    readWorkspace: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('getProjectWorkspace', {
        params: { projectId },
        signal,
      })
      return workspace.parse(value)
    },
    listMembers: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listProjectMembers', {
        params: { projectId },
        signal,
      })
      return projectMembers.parse(value).items
    },
    readRecord: async (params: RecordParams, signal: Cancellation) => {
      const { value } = await request('getRecord', { params, signal })
      return record.parse(value)
    },
    readRecordForm: async (params: RecordParams, signal: Cancellation) => {
      const { value } = await request('getRecordDetailForm', { params, signal })
      return recordForm.parse(value)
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
