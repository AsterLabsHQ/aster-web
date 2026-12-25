import * as z from 'zod/mini'
import {
  changedTitle,
  changedValues,
  conflicts,
  fieldValue,
  owners,
  recordRevision,
  scalar,
  schedule,
} from './fields'
import {
  createTransport,
  type Cancellation,
  type Operation,
  type Token,
} from './index'
import {
  id,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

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
const batchPath = '/open/v1/projects/{projectId}/records/batch-'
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
  [
    'queryRecords',
    send('POST', '/open/v1/projects/{projectId}/records:query', recordQuery),
  ],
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
]

export function connectRecordList(token: Token) {
  const request = createTransport(registry, token)
  // Nothing changes when the server refuses one of the items.
  async function changeTogether(
    [preview, apply]: readonly [
      Parameters<typeof request>[0],
      Parameters<typeof request>[0],
    ],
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
  }
}
