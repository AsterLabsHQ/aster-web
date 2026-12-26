import * as z from 'zod/mini'
import {
  changedTitle,
  changedValues,
  conflicts,
  distinct,
  recordFields,
  recordRevision,
  scalar,
  schedule,
  statusCategory,
} from './fields'
import {
  createTransport,
  type Cancellation,
  type Operation,
  type Token,
} from './index'
import {
  id,
  moment,
  positiveRevision,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const count = z.int().check(z.nonnegative())
type Snapshot = Schemas['WorkItemQuerySnapshot']
const recordRow: z.ZodMiniType<
  Pick<
    Snapshot,
    | keyof typeof recordFields
    | 'title'
    | 'createdAt'
    | 'canEdit'
    | 'hasNewWorkflowVersion'
    | 'statusColor'
  > &
    Required<Pick<Snapshot, 'statusName' | 'statusCategory'>>
> = z.object({
  ...recordFields,
  title: z.string(),
  createdAt: moment,
  canEdit: z.boolean(),
  hasNewWorkflowVersion: z.exactOptional(z.boolean()),
  // The project query includes the name and category from the pinned workflow.
  statusName: z.string().check(z.minLength(1)),
  statusCategory,
  statusColor: z.exactOptional(
    z.enum([
      'gray',
      'red',
      'orange',
      'yellow',
      'green',
      'teal',
      'blue',
      'purple',
      'pink',
      'brown',
    ]),
  ),
})
const recordPage = z.object({
  configRevision: positiveRevision,
  items: z.array(recordRow).check(z.maxLength(100)),
  total: z.exactOptional(count),
  position: z.exactOptional(count),
})
type Filter = Schemas['RecordQueryFilter']
const dateOffset = z.int().check(z.gte(-999), z.lte(999))
const predicate = {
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
  value: z.exactOptional(scalar),
  includeCurrentMember: z.exactOptional(z.literal(true)),
  relativeDate: z.exactOptional(
    z
      .strictObject({
        unit: z.enum(['day', 'week', 'month']),
        from: dateOffset,
        to: dateOffset,
      })
      .check(z.refine(({ from, to }) => from <= to)),
  ),
}
const choices = new Set(['status', 'type', 'state', 'sprint'])
const dates = new Set(['start_date', 'due_date', 'created_at', 'updated_at'])
function validOperand({
  operator,
  property,
  part,
  value,
  includeCurrentMember,
  relativeDate,
}: Filter) {
  if (operator === 'is_empty' || operator === 'is_set')
    return (
      property !== 'state' &&
      value === undefined &&
      includeCurrentMember === undefined &&
      relativeDate === undefined
    )
  if (
    operator === 'any_of' ||
    operator === 'none_of' ||
    operator === 'all_of'
  ) {
    if (part !== undefined || relativeDate !== undefined) return false
    if (property !== undefined && property !== 'assignee')
      return (
        choices.has(property) &&
        operator !== 'all_of' &&
        includeCurrentMember === undefined &&
        Array.isArray(value)
      )
    return value === undefined
      ? includeCurrentMember === true
      : Array.isArray(value)
  }
  if (
    includeCurrentMember !== undefined ||
    property === 'state' ||
    property === 'sprint'
  )
    return false
  if (property === 'assignee' && (operator === 'eq' || operator === 'ne'))
    return false
  if (
    (relativeDate !== undefined || operator === 'within') &&
    property !== undefined &&
    !dates.has(property)
  )
    return false
  if (relativeDate !== undefined)
    return (
      value === undefined &&
      (operator === 'lt' ||
        operator === 'lte' ||
        operator === 'gt' ||
        operator === 'gte' ||
        operator === 'within')
    )
  if (operator === 'within')
    return typeof value === 'object' && !Array.isArray(value)
  if (operator === 'contains' || operator === 'not_contains')
    return typeof value === 'string'
  return value !== undefined
}
const leaf = z
  .union([
    z.strictObject({
      fieldId: id,
      part: z.exactOptional(z.enum(['start', 'end'])),
      ...predicate,
    }),
    z.strictObject({
      property: z.enum([
        'title',
        'number',
        'type',
        'status',
        'assignee',
        'created_at',
        'updated_at',
        'start_date',
        'due_date',
        'estimate_minutes',
        'state',
        'sprint',
      ]),
      ...predicate,
    }),
  ])
  .check(z.refine(validOperand))

function filterAt(level: number): z.ZodMiniType<Filter> {
  if (level === 4) return leaf
  const children = z
    .array(filterAt(level + 1))
    .check(z.minLength(1), z.maxLength(64))
  return z.union([
    z.strictObject({ all: children }),
    z.strictObject({ any: children }),
    leaf,
  ])
}
function nodes(filter: Filter): number {
  const children = filter.all ?? filter.any ?? []
  return children.reduce((total, item) => total + nodes(item), 1)
}
const recordFilter = filterAt(1).check(
  z.refine((filter) => nodes(filter) <= 64),
)
const direction = z.enum(['asc', 'desc'])
type Query = Pick<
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
const recordQuery: z.ZodMiniType<Query> = z.strictObject({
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

function records(max: number) {
  return z.strictObject({
    recordIds: z
      .array(recordId)
      .check(z.minLength(1), z.maxLength(max), z.refine(distinct)),
  })
}
const reason = {
  code: z.exactOptional(z.string()),
  message: z.exactOptional(z.string()),
}
const capabilities: z.ZodMiniType<Schemas['RecordCapabilities']> = z.object({
  configRevision: positiveRevision,
  items: z.array(
    z
      .object({
        id: recordId,
        ...reason,
        actions: z
          .array(
            z.enum([
              'update',
              'batchUpdate',
              'transition',
              'archive',
              'delete',
              'export',
              'unarchive',
              'changeType',
              'terminate',
              'resume',
              'freeze',
              'unfreeze',
            ]),
          )
          .check(z.refine(distinct)),
        writableFieldIds: z.array(id).check(z.refine(distinct)),
      })
      .check(
        z.refine(
          ({ actions, writableFieldIds }) =>
            actions.includes('update') || writableFieldIds.length === 0,
        ),
      ),
  ),
})
const transitionTargets: z.ZodMiniType<Schemas['RecordTransitionTargets']> =
  z.object({
    configRevision: positiveRevision,
    items: z.array(
      z.object({
        id: recordId,
        ...reason,
        status: z.exactOptional(id),
        batchAllowed: z.boolean(),
        targets: z.array(
          z.object({
            status: id,
            allowed: z.boolean(),
            hasForm: z.exactOptional(z.boolean()),
            requiresForm: z.exactOptional(z.boolean()),
            willArchive: z.exactOptional(z.boolean()),
            ...reason,
          }),
        ),
      }),
    ),
  })

// Several items change together or not at all. The server first says whether they can.
type Batch<Item> = {
  expectedConfigRevision: number
  items: Item[]
}
type Update = Schemas['RecordBatchUpdateItem']
type Move = Pick<
  Schemas['RecordBatchTransitionItem'],
  'id' | 'revision' | 'status'
>
const batchItem = { id: recordId, revision: recordRevision }
const update: z.ZodMiniType<Update> = z
  .strictObject({
    ...batchItem,
    title: z.exactOptional(changedTitle),
    values: z.exactOptional(
      changedValues.check(
        z.refine((values) => Object.keys(values).length <= 80),
      ),
    ),
    schedule: z.exactOptional(schedule),
    assigneeIds: z.exactOptional(z.array(id)),
  })
  .check(
    z.refine(
      ({ title, values, schedule, assigneeIds }) =>
        title !== undefined ||
        schedule !== undefined ||
        assigneeIds !== undefined ||
        (values !== undefined && Object.keys(values).length > 0),
    ),
  )
const move: z.ZodMiniType<Move> = z.strictObject({ ...batchItem, status: id })
function uniqueIds(items: readonly { id: string }[]) {
  return distinct(items.map(({ id }) => id))
}
const recordUpdates = z.strictObject({
  expectedConfigRevision: positiveRevision,
  items: z
    .array(update)
    .check(z.minLength(1), z.maxLength(500), z.refine(uniqueIds)),
})
const recordTransitions = z.strictObject({
  expectedConfigRevision: positiveRevision,
  items: z
    .array(move)
    .check(z.minLength(1), z.maxLength(50), z.refine(uniqueIds)),
})
const previewHash = z.string().check(z.regex(/^[0-9a-f]{64}$/))
const issue = { code: z.string(), message: z.string() }
const fieldError = z.union([
  z.strictObject({ ...issue, fieldId: id }),
  z.strictObject({
    ...issue,
    property: z.enum(['title', 'assignees', 'schedule']),
  }),
])
const batchPreview: z.ZodMiniType<Schemas['RecordBatchUpdatePreview']> =
  z.object({
    configRevision: positiveRevision,
    canApply: z.boolean(),
    previewHash: z.exactOptional(previewHash),
    items: z.array(
      z.object({
        id: recordId,
        allowed: z.boolean(),
        willArchive: z.exactOptional(z.boolean()),
        ...reason,
        fieldErrors: z.exactOptional(z.array(fieldError)),
      }),
    ),
  })
const batchResult: z.ZodMiniType<Schemas['WorkItemBatchResult']> = z.object({
  configRevision: positiveRevision,
  items: z.array(z.strictObject(batchItem)),
})
const path = '/open/v1/projects/{projectId}/records'
const batchPath = path + '/batch-'
const together = (action: string, schema: z.ZodMiniType): Operation => ({
  ...send('POST', batchPath + action, schema),
  preconditions: ['expectedConfigRevision'],
  conflicts: {
    ...conflicts,
    stale_config_revision: 'diff',
    invalid_record_batch_preview: 'diff',
  },
})
const registry: Registry = [
  ['queryRecords', send('POST', path + ':query', recordQuery)],
  [
    'listRecordCapabilities',
    send('POST', path + ':capabilities', records(100)),
  ],
  [
    'listRecordTransitionTargets',
    send('POST', batchPath + 'transition:targets', records(50)),
  ],
  ['previewRecordBatchUpdate', together('update:preview', recordUpdates)],
  [
    'applyRecordBatchUpdate',
    {
      ...together('update:apply', z.extend(recordUpdates, { previewHash })),
      idempotency: true,
    },
  ],
  [
    'previewRecordBatchTransition',
    together('transition:preview', recordTransitions),
  ],
  [
    'applyRecordBatchTransition',
    {
      ...together(
        'transition:apply',
        z.extend(recordTransitions, { previewHash }),
      ),
      idempotency: true,
    },
  ],
]

function verifyBatch(
  batch: Batch<{ id: string }>,
  answer: { configRevision: number; items: { id: string }[] },
) {
  // A result can come in another order, but it must name every item exactly once.
  const expected = new Set(batch.items.map(({ id }) => id))
  if (
    answer.configRevision !== batch.expectedConfigRevision ||
    answer.items.length !== expected.size ||
    answer.items.some(({ id }) => !expected.delete(id))
  )
    throw new Error('RECORDS_BATCH')
}

export function connectRecordList(token: Token) {
  const request = createTransport(registry, token)
  async function forRecords<Answer extends { items: { id: string }[] }>(
    operation: 'listRecordCapabilities' | 'listRecordTransitionTargets',
    schema: z.ZodMiniType<Answer>,
    projectId: string,
    recordIds: readonly string[],
    signal: Cancellation,
  ) {
    const { value } = await request(operation, {
      params: { projectId },
      body: { recordIds },
      signal,
    })
    const answer = schema.parse(value)
    if (
      answer.items.length !== recordIds.length ||
      answer.items.some(({ id }, index) => id !== recordIds.at(index))
    )
      throw new Error('RECORDS_IDS')
    return answer
  }
  // Nothing changes when the server refuses one of the items.
  async function changeTogether(
    action: 'Update' | 'Transition',
    schema: z.ZodMiniType<Batch<Update | Move>>,
    projectId: string,
    idempotencyKey: string,
    input: Batch<Update | Move>,
  ) {
    // Keep the exact input the server will confirm, even if the caller edits again.
    const parsed = schema.safeParse(input)
    if (!parsed.success) throw new Error('TRANSPORT_BODY')
    const batch = parsed.data
    const params = { projectId }
    const session = token()
    const checked = await request('previewRecordBatch' + action, {
      params,
      body: batch,
    })
    const preview = batchPreview.parse(checked.value)
    verifyBatch(batch, preview)
    if (
      !preview.canApply ||
      preview.items.some(
        ({ allowed, willArchive }) => !allowed || willArchive === true,
      )
    )
      return {
        refused: preview.items.flatMap(({ allowed, code, fieldErrors }) =>
          allowed
            ? []
            : [
                ...(code === undefined ? [] : [code]),
                ...(fieldErrors ?? []).map((error) => error.code),
              ],
        ),
      }
    if (preview.previewHash === undefined) throw new Error('RECORDS_PREVIEW')
    if (token() !== session) throw new Error('SESSION_OUTDATED')
    const { value } = await request('applyRecordBatch' + action, {
      params,
      idempotencyKey,
      body: { ...batch, previewHash: preview.previewHash },
    })
    const result = batchResult.parse(value)
    verifyBatch(batch, result)
    return { changed: result.items }
  }
  return {
    queryRecords: async (
      projectId: string,
      body: Query,
      signal: Cancellation,
    ) => {
      const { value } = await request('queryRecords', {
        params: { projectId },
        body,
        signal,
      })
      const page = recordPage.parse(value)
      if (page.items.length > body.limit || !uniqueIds(page.items))
        throw new Error('RECORDS_WINDOW')
      return page
    },
    listRecordCapabilities: (
      projectId: string,
      recordIds: readonly string[],
      signal: Cancellation,
    ) =>
      forRecords(
        'listRecordCapabilities',
        capabilities,
        projectId,
        recordIds,
        signal,
      ),
    listRecordTransitionTargets: (
      projectId: string,
      recordIds: readonly string[],
      signal: Cancellation,
    ) =>
      forRecords(
        'listRecordTransitionTargets',
        transitionTargets,
        projectId,
        recordIds,
        signal,
      ),
    changeRecords: (projectId: string, key: string, batch: Batch<Update>) =>
      changeTogether('Update', recordUpdates, projectId, key, batch),
    moveRecords: (projectId: string, key: string, batch: Batch<Move>) =>
      changeTogether('Transition', recordTransitions, projectId, key, batch),
  }
}
