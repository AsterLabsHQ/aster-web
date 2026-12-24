import * as z from 'zod/mini'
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

const id = z.string().check(z.regex(/^[a-zA-Z0-9_.-]{1,128}$/))
const memberSession: z.ZodMiniType<Schemas['MemberSession']> = z.object({
  tenantId: id,
  memberId: id,
  name: z.string(),
  tenantAdmin: z.boolean(),
  expiresAt: z.string(),
  // It goes into a header.
  csrfToken: z.string().check(z.regex(/^[\x21-\x7e]+$/)),
})
const invitation: z.ZodMiniType<Schemas['PasswordSetupInvitation']> = z.object({
  tenantName: z.string().check(z.minLength(1)),
  memberName: z.string().check(z.minLength(1)),
  login: z.string().check(z.minLength(1)),
  expiresAt: z.string(),
})

// The answers below hold more than the app reads.
const space: z.ZodMiniType<Pick<Schemas['Space'], 'id' | 'name' | 'iconKey'>> =
  z.object({
    id,
    name: z.string(),
    iconKey: z.exactOptional(
      z.enum(['', 'building', 'code', 'film', 'layers', 'rocket', 'shapes']),
    ),
  })
const project: z.ZodMiniType<
  Pick<Schemas['Project'], 'id' | 'name' | 'spaceId'>
> = z.object({ id, name: z.string(), spaceId: id })
const spaces = z.object({ items: z.array(space) })
const projects = z.object({ items: z.array(project) })
// The server leaves out a default value, which the generated type does not say.
type Module = Pick<
  Schemas['ProjectModule'],
  'id' | 'typeId' | 'name' | 'icon'
> &
  Partial<Pick<Schemas['ProjectModule'], 'hidden'>>
const module: z.ZodMiniType<Module> = z.object({
  id,
  typeId: id,
  name: z.string().check(z.minLength(1)),
  icon: z.exactOptional(
    z.enum(['layers', 'list', 'board', 'box', 'bookmark', 'clipboard']),
  ),
  hidden: z.exactOptional(z.boolean()),
})
const projectMember: z.ZodMiniType<
  Pick<Schemas['ProjectMember'], 'id' | 'name'>
> = z.object({ id, name: z.string() })
const projectMembers = z.object({ items: z.array(projectMember) })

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
const recordId = z.uuidv7()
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
type Workflow = {
  statuses: Pick<Schemas['WorkflowStatus'], 'id' | 'name' | 'category'>[]
  transitions: Schemas['WorkflowTransition'][]
}
const workflow: z.ZodMiniType<Workflow> = z.object({
  statuses: z.array(
    z.object({
      id,
      name: z.string().check(z.minLength(1)),
      category: z.enum(['todo', 'in_progress', 'done']),
    }),
  ),
  transitions: z.array(transition),
})
const recordType: z.ZodMiniType<
  Pick<Schemas['RecordType'], 'id' | 'name' | 'isTask' | 'overallSchedule'> & {
    fields: FormField[]
    workflow?: Workflow
  }
> = z.object({
  id,
  name: z.string().check(z.minLength(1)),
  isTask: z.boolean(),
  overallSchedule: z.exactOptional(
    z.object({
      dateRangeFieldId: id,
      estimateFieldId: id,
      roleIds: z.array(id),
    }),
  ),
  fields: z.array(stepField),
  workflow: z.exactOptional(workflow),
})
const workspace = z.object({
  project,
  configRevision: z.exactOptional(z.int()),
  role: z.enum(['admin', 'editor', 'viewer']),
  types: z.array(recordType),
  modules: z.array(module),
})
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
    workflow?: Workflow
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
  workflow: z.exactOptional(workflow),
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
const count = z.int().check(z.nonnegative())
const recordRow: z.ZodMiniType<
  Pick<
    Schemas['WorkItemQuerySnapshot'],
    | 'id'
    | 'displayCode'
    | 'typeId'
    | 'title'
    | 'status'
    | 'values'
    | 'assigneeIds'
    | 'canEdit'
    | 'hasNewWorkflowVersion'
    | 'revision'
  >
> = z.object({
  id: recordId,
  displayCode: z.exactOptional(z.string().check(z.minLength(1))),
  typeId: id,
  title: z.string().check(z.minLength(1)),
  status: id,
  values: z.record(id, fieldValue),
  assigneeIds: z.array(id),
  canEdit: z.boolean(),
  hasNewWorkflowVersion: z.exactOptional(z.boolean()),
  revision: recordRevision,
})
const recordPage = z.object({
  configRevision: z.int(),
  items: z.array(recordRow),
  total: z.exactOptional(count),
  position: z.exactOptional(count),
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

const spaceMembers = z.object({ items: z.array(projectMember) })
// Minutes as a decimal number.
const minutes = z.string().check(z.regex(/^\d+(?:\.\d+)?$/))
const workloadPage = z.object({
  days: z.array(z.object({ date: z.iso.date(), working: z.boolean() })),
  members: z.array(
    z.object({
      memberId: id,
      name: z.string(),
      scheduledCount: count,
      incompleteCount: count,
      unscheduledCount: count,
      allocatedMinutes: z.exactOptional(minutes),
    }),
  ),
  items: z.array(
    z.object({
      memberId: id,
      projectId: id,
      projectName: z.string(),
      recordId,
      recordTitle: z.string(),
      kind: z.enum(['node', 'work_item', 'subtask']),
      nodeId: z.exactOptional(id),
      name: z.string(),
      scheduleStatus: z.enum(['scheduled', 'incomplete', 'unscheduled']),
      plannedStartDate: z.exactOptional(z.iso.date()),
      plannedDueDate: z.exactOptional(z.iso.date()),
      estimatedMinutes: z.exactOptional(count),
      allocatedMinutes: z.exactOptional(minutes),
      segments: z.array(
        z.object({
          startDate: z.exactOptional(z.iso.date()),
          dueDate: z.exactOptional(z.iso.date()),
          estimatedMinutes: z.exactOptional(count),
        }),
      ),
    }),
  ),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})
const workloadQuery: z.ZodMiniType<
  Pick<
    Body<'querySpaceWorkloadTimeline'>,
    | 'scope'
    | 'memberIds'
    | 'dateRange'
    | 'search'
    | 'includeUnscheduled'
    | 'onlyScheduledMembers'
    | 'memberSort'
    | 'limit'
    | 'cursor'
  >
> = z.strictObject({
  scope: z.literal('team'),
  memberIds: z.array(id).check(z.minLength(1), z.maxLength(100)),
  dateRange: z.strictObject({
    startDate: z.iso.date(),
    endDate: z.iso.date(),
  }),
  search: z.exactOptional(z.string().check(z.minLength(1), z.maxLength(200))),
  includeUnscheduled: z.boolean(),
  onlyScheduledMembers: z.boolean(),
  memberSort: z.exactOptional(
    z.enum([
      'allocated_minutes_asc',
      'allocated_minutes_desc',
      'scheduled_work_items_asc',
      'scheduled_work_items_desc',
    ]),
  ),
  limit: z.int().check(z.gte(1), z.lte(200)),
  cursor: z.exactOptional(z.string().check(z.minLength(1))),
})

const operand = z.exactOptional(scalar)
// The tree of the contract, four levels at most.
const recordFilter: z.ZodMiniType<Schemas['RecordQueryFilter']> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(recordFilter).check(z.minLength(1)) }),
    z.strictObject({ any: z.array(recordFilter).check(z.minLength(1)) }),
    z.strictObject({
      fieldId: id,
      operator: z.enum([
        'eq',
        'ne',
        'lt',
        'lte',
        'gt',
        'gte',
        'contains',
        'is_empty',
        'is_set',
        'any_of',
        'none_of',
        'all_of',
        'not_contains',
        'within',
      ]),
      value: operand,
      includeCurrentMember: z.exactOptional(z.literal(true)),
      relativeDate: z.exactOptional(
        z.strictObject({
          unit: z.enum(['day', 'week', 'month']),
          from: z.int(),
          to: z.int(),
        }),
      ),
    }),
  ]),
)
const direction = z.enum(['asc', 'desc'])
const recordQuery: z.ZodMiniType<
  Pick<
    Body<'queryRecords'>,
    | 'typeIds'
    | 'search'
    | 'filter'
    | 'fieldSorts'
    | 'limit'
    | 'offset'
    | 'includeTotal'
    | 'positionOf'
  >
> = z.strictObject({
  typeIds: z.array(id).check(z.length(1)),
  search: z.exactOptional(z.string().check(z.minLength(1), z.maxLength(200))),
  filter: z.exactOptional(recordFilter),
  fieldSorts: z.exactOptional(
    z
      .array(
        z.union([
          z.strictObject({ fieldId: id, direction }),
          z.strictObject({
            property: z.enum([
              'title',
              'number',
              'status',
              'created_at',
              'updated_at',
              'start_date',
              'due_date',
              'manual',
            ]),
            direction,
          }),
        ]),
      )
      .check(z.minLength(1), z.maxLength(3)),
  ),
  limit: z.int().check(z.gte(1), z.lte(100)),
  offset: z.exactOptional(z.int().check(z.gte(0), z.lte(1_000_000))),
  includeTotal: z.boolean(),
  positionOf: z.exactOptional(recordId),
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

// Several items change together or not at all. The server first says whether they can.
const previewHash = z.exactOptional(z.string().check(z.regex(/^[0-9a-f]{64}$/)))
const batch = { expectedConfigRevision: z.int(), previewHash }
type Batch<Item> = {
  expectedConfigRevision: number
  previewHash?: string
  items: Item[]
}
const recordUpdates: z.ZodMiniType<Batch<Schemas['RecordBatchUpdateItem']>> =
  z.strictObject({
    ...batch,
    items: z
      .array(
        z.strictObject({
          id: recordId,
          revision: recordRevision,
          title: z.exactOptional(changedTitle),
          values: z.exactOptional(changedValues),
          schedule: z.exactOptional(schedule),
          assigneeIds: z.exactOptional(owners),
        }),
      )
      .check(z.minLength(1), z.maxLength(500)),
  })
const recordTransitions: z.ZodMiniType<
  Batch<
    Pick<Schemas['RecordBatchTransitionItem'], 'id' | 'revision' | 'status'>
  >
> = z.strictObject({
  ...batch,
  items: z
    .array(
      z.strictObject({ id: recordId, revision: recordRevision, status: id }),
    )
    .check(z.minLength(1), z.maxLength(50)),
})
const batchPreview = z.object({
  previewHash,
  items: z.array(
    z.object({
      allowed: z.boolean(),
      code: z.exactOptional(z.string()),
      fieldErrors: z.exactOptional(z.array(z.object({ code: z.string() }))),
    }),
  ),
})
const batchResult = z.object({
  items: z.array(z.object({ id: recordId, revision: recordRevision })),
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

const secret = z.string().check(z.minLength(1))
const credentials: z.ZodMiniType<Body<'createPasswordSession'>> =
  z.strictObject({
    login: z.string().check(z.minLength(1), z.maxLength(254)),
    password: secret,
  })
const setupToken: z.ZodMiniType<Body<'inspectPasswordSetup'>> = z.strictObject({
  token: secret,
})
const newPassword: z.ZodMiniType<Body<'completePasswordSetup'>> =
  z.strictObject({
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
const accepts = (schema: z.ZodMiniType) => (body: unknown) =>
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
  schema: z.ZodMiniType,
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
const batchPath = '/open/v1/projects/{projectId}/records/batch-'
const conflicts = { stale_revision: 'diff' } as const
const together = (action: string, schema: z.ZodMiniType): Operation => ({
  ...send('POST', batchPath + action, schema),
  preconditions: ['expectedConfigRevision'],
  conflicts: {
    ...conflicts,
    stale_config_revision: 'diff',
    invalid_record_batch_preview: 'diff',
  },
})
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
  ['listSpaceMembers', read('/open/v1/spaces/{spaceId}/members')],
  [
    'querySpaceWorkloadTimeline',
    // It only reads, but the question is too long for an address.
    send(
      'POST',
      '/open/v1/spaces/{spaceId}/workload-timeline:query',
      workloadQuery,
    ),
  ],
  ['listProjects', read('/open/v1/projects')],
  [
    'queryRecords',
    send('POST', '/open/v1/projects/{projectId}/records:query', recordQuery),
  ],
  ['getProjectWorkspace', read('/open/v1/projects/{projectId}/workspace')],
  ['listProjectMembers', read('/open/v1/projects/{projectId}/members')],
  ['getRecord', read(recordPath)],
  ['getRecordDetailForm', read(recordPath + '/detail-form')],
  ['previewRecordBatchUpdate', together('update:preview', recordUpdates)],
  [
    'applyRecordBatchUpdate',
    { ...together('update:apply', recordUpdates), idempotency: true },
  ],
  [
    'previewRecordBatchTransition',
    together('transition:preview', recordTransitions),
  ],
  [
    'applyRecordBatchTransition',
    { ...together('transition:apply', recordTransitions), idempotency: true },
  ],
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
])

type RecordParams = { projectId: string; recordId: string }

// The calls of the public API. The CSRF token of the session stays in here.
export function createApi() {
  let csrf: string | undefined
  const request = createTransport(registry, () => csrf)
  // Nothing changes when the server refuses one of the items.
  async function changeTogether(
    [preview, apply]: readonly [keyof operations, keyof operations],
    projectId: string,
    idempotencyKey: string,
    batch: Batch<unknown>,
  ) {
    const params = { projectId }
    const checked = await request(preview, { params, body: batch })
    const { previewHash, items } = batchPreview.parse(checked.value)
    if (previewHash === undefined)
      return {
        refused: items.flatMap(({ allowed, code, fieldErrors }) =>
          allowed ? [] : [code ?? fieldErrors?.at(0)?.code ?? 'refused'],
        ),
      }
    const { value } = await request(apply, {
      params,
      idempotencyKey,
      body: { ...batch, previewHash },
    })
    return { changed: batchResult.parse(value).items }
  }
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
    listSpaceMembers: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('listSpaceMembers', {
        params: { spaceId },
        signal,
      })
      return spaceMembers.parse(value).items
    },
    queryWorkload: async (
      spaceId: string,
      body: z.input<typeof workloadQuery>,
      signal: Cancellation,
    ) => {
      const { value } = await request('querySpaceWorkloadTimeline', {
        params: { spaceId },
        body,
        signal,
      })
      return workloadPage.parse(value)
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
    queryRecords: async (
      projectId: string,
      body: z.input<typeof recordQuery>,
      signal: Cancellation,
    ) => {
      const { value } = await request('queryRecords', {
        params: { projectId },
        body,
        signal,
      })
      return recordPage.parse(value)
    },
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
    changeRecords: (
      projectId: string,
      key: string,
      batch: Batch<Schemas['RecordBatchUpdateItem']>,
    ) =>
      changeTogether(
        ['previewRecordBatchUpdate', 'applyRecordBatchUpdate'],
        projectId,
        key,
        batch,
      ),
    moveRecords: (
      projectId: string,
      key: string,
      batch: Batch<
        Pick<Schemas['RecordBatchTransitionItem'], 'id' | 'revision' | 'status'>
      >,
    ) =>
      changeTogether(
        ['previewRecordBatchTransition', 'applyRecordBatchTransition'],
        projectId,
        key,
        batch,
      ),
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
