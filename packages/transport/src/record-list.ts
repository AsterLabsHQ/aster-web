import * as z from 'zod/mini'
import {
  changedTitle,
  changedValues,
  conflicts,
  distinct,
  lifecycleGrants,
  recordRevision,
  schedule,
} from './fields'
import {
  createTransport,
  type Cancellation,
  type Operation,
  type Token,
} from './index'
import {
  empty,
  id,
  positiveRevision,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import {
  readGroups,
  recordGrouping,
  recordPage,
  recordQuery,
  type Query,
} from './record-query'
export { connectSavedViews } from './saved-views'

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
              'export',
              ...lifecycleGrants,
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
        targets: z
          .array(
            z.object({
              status: id,
              allowed: z.boolean(),
              hasForm: z.exactOptional(z.boolean()),
              requiresForm: z.exactOptional(z.boolean()),
              willArchive: z.exactOptional(z.boolean()),
              ...reason,
            }),
          )
          .check(
            z.refine((targets) =>
              distinct(targets.map(({ status }) => status)),
            ),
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
type Move = Schemas['RecordBatchTransitionItem']
const placement = z.union([
  z.strictObject({ beforeId: recordId }),
  z.strictObject({ afterId: recordId }),
]) satisfies z.ZodMiniType<Schemas['RecordPlacement']>
type Placement = z.output<typeof placement>
function anchor(place: Placement) {
  return 'beforeId' in place ? place.beforeId : place.afterId
}
const recordRank = z
  .strictObject({
    recordIds: z
      .array(recordId)
      .check(z.minLength(1), z.maxLength(50), z.refine(distinct)),
    placement,
  })
  .check(
    z.refine((input) => !input.recordIds.includes(anchor(input.placement))),
  ) satisfies z.ZodMiniType<Body<'rankRecords'>>

const batchItem = { id: recordId, revision: recordRevision }
const values = z.exactOptional(
  changedValues.check(z.refine((entries) => Object.keys(entries).length <= 80)),
)
const update: z.ZodMiniType<Update> = z
  .strictObject({
    ...batchItem,
    title: z.exactOptional(changedTitle),
    values,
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
const move: z.ZodMiniType<Move> = z.strictObject({
  ...batchItem,
  status: id,
  transitionValues: values,
})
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
  placement: z.exactOptional(placement),
})
function validPlacement(batch: z.output<typeof recordTransitions>) {
  const place = batch.placement
  return !place || !batch.items.some((item) => item.id === anchor(place))
}
const movePreview = recordTransitions.check(z.refine(validPlacement))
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
    stale_record_placement: 'rebuild',
  },
})
const registry: Registry = [
  ['queryRecords', send('POST', path + ':query', recordQuery)],
  ['groupRecords', send('POST', path + ':group', recordGrouping)],
  [
    'rankRecords',
    {
      ...send('POST', path + ':rank', recordRank),
      ...empty,
      conflicts: { stale_record_placement: 'rebuild' },
    },
  ],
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
  ['previewRecordBatchTransition', together('transition:preview', movePreview)],
  [
    'applyRecordBatchTransition',
    {
      ...together(
        'transition:apply',
        z
          .extend(recordTransitions, { previewHash })
          .check(z.refine(validPlacement)),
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
    archiveIds?: readonly string[],
  ) {
    // Keep the exact input the server will confirm, even if the caller edits again.
    const parsed = schema.safeParse(input)
    if (!parsed.success) throw new Error('TRANSPORT_BODY')
    const batch = parsed.data
    const confirmed = new Set(archiveIds)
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
        ({ id, allowed, willArchive }) =>
          !allowed || (willArchive === true) !== confirmed.has(id),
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
    groupRecords: async (
      projectId: string,
      body: z.output<typeof recordGrouping>,
      signal: Cancellation,
    ) => {
      const { value } = await request('groupRecords', {
        params: { projectId },
        body,
        signal,
      })
      return readGroups(value, body)
    },
    rankRecords: async (
      projectId: string,
      body: { recordIds: readonly string[]; placement: Placement },
    ) => {
      await request('rankRecords', { params: { projectId }, body })
      return undefined
    },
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
    moveRecords: (
      projectId: string,
      key: string,
      batch: Batch<Move> & { placement?: Placement },
      archiveIds?: readonly string[],
    ) =>
      changeTogether(
        'Transition',
        movePreview,
        projectId,
        key,
        batch,
        archiveIds,
      ),
  }
}
