import * as z from 'zod/mini'
import { conflicts, previewHash } from './fields'
import {
  createTransport,
  type Cancellation,
  type Operation,
  type Token,
} from './index'
import { send, type Registry, type Schemas } from './operations'
import {
  confirmedTransitions,
  confirmedUpdates,
  lifecycle,
  nodeActions,
  recordTransitions,
  recordUpdates,
} from './batch-input'
import {
  batchPreview,
  batchResult,
  lifecyclePreview,
  lifecycleResult,
  receipt,
  expectBatch,
  type Input,
  type Result,
} from './batch-result'

const path = '/open/v1/projects/{projectId}/records/'
const together = (route: string, schema: z.ZodMiniType): Operation => ({
  ...send('POST', path + route, schema),
  preconditions: ['expectedConfigRevision'],
  conflicts: {
    ...conflicts,
    stale_config_revision: 'diff',
    invalid_record_batch_preview: 'repreview',
    invalid_record_batch_lifecycle_preview: 'repreview',
    stale_record_placement: 'rebuild',
    idempotency_conflict: 'stop',
    idempotency_key_conflict: 'stop',
    node_attempt_conflict: 'diff',
  },
})

function pair<
  Batch extends Input,
  Preview extends Result,
  Output extends Result | Schemas['RecordNodeIntentReceipt'],
>(
  token: Token,
  route: string,
  check: Registry[number][0],
  commit: Registry[number][0],
  input: z.ZodMiniType<Batch>,
  confirmed: z.ZodMiniType<Batch & { previewHash: string }>,
  preview: z.ZodMiniType<Preview>,
  output: z.ZodMiniType<Output>,
  status: 200 | 202,
) {
  const request = createTransport(
    [
      [check, together(route + ':preview', input)],
      [
        commit,
        {
          ...together(route + ':apply', confirmed),
          idempotency: true,
          statuses: [status],
        },
      ],
    ],
    token,
  )
  return {
    preview: async (projectId: string, body: Batch, signal?: Cancellation) => {
      const verify = expectBatch(body)
      const { value } = await request(check, {
        params: { projectId },
        body,
        ...(signal && { signal }),
      })
      const result = preview.parse(value)
      verify(result)
      return result
    },
    apply: async (
      projectId: string,
      idempotencyKey: string,
      body: Batch,
      hash: string,
    ) => {
      const verify = expectBatch(body)
      const { value } = await request(commit, {
        params: { projectId },
        idempotencyKey,
        body: { ...body, previewHash: hash },
      })
      const result = output.parse(value)
      if ('items' in result) verify(result)
      return result
    },
  }
}

function editPairs(token: Token) {
  return {
    update: pair(
      token,
      'batch-update',
      'previewRecordBatchUpdate',
      'applyRecordBatchUpdate',
      recordUpdates,
      confirmedUpdates,
      batchPreview,
      batchResult,
      200,
    ),
    transition: pair(
      token,
      'batch-transition',
      'previewRecordBatchTransition',
      'applyRecordBatchTransition',
      recordTransitions,
      confirmedTransitions,
      batchPreview,
      batchResult,
      200,
    ),
  }
}

export function connectDirectBatches(token: Token) {
  return {
    ...editPairs(token),
    lifecycle: pair(
      token,
      'batch-lifecycle',
      'previewRecordBatchLifecycle',
      'applyRecordBatchLifecycle',
      lifecycle,
      z.extend(lifecycle, { previewHash }),
      lifecyclePreview,
      lifecycleResult,
      200,
    ),
    node: pair(
      token,
      'batch-node-action',
      'previewRecordBatchNodeAction',
      'applyRecordBatchNodeAction',
      nodeActions,
      z.extend(nodeActions, { previewHash }),
      batchPreview,
      receipt,
      202,
    ),
  }
}

// An inline edit or a card move already has the person's agreement to its archive effects.
export function inlineBatches(token: Token) {
  const { update, transition } = editPairs(token)
  function changeTogether<Batch extends Input>(
    schema: z.ZodMiniType<Batch>,
    api: {
      preview: (
        projectId: string,
        input: Batch,
      ) => Promise<Schemas['RecordBatchUpdatePreview']>
      apply: (
        projectId: string,
        key: string,
        input: Batch,
        hash: string,
      ) => Promise<Schemas['WorkItemBatchResult']>
    },
  ) {
    return async (
      projectId: string,
      key: string,
      input: Batch,
      archiveIds?: readonly string[],
    ) => {
      // Keep the exact input the server will confirm, even if the caller edits again.
      const parsed = schema.safeParse(input)
      if (!parsed.success) throw new Error('TRANSPORT_BODY')
      const batch = parsed.data
      const confirmed = new Set(archiveIds)
      const session = token()
      const preview = await api.preview(projectId, batch)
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
      const result = await api.apply(projectId, key, batch, preview.previewHash)
      return { changed: result.items }
    }
  }
  return {
    changeRecords: changeTogether(recordUpdates, update),
    moveRecords: changeTogether(recordTransitions, transition),
  }
}
