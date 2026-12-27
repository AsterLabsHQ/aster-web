import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import {
  connectBatchJobs,
  connectDirectBatches,
} from '@aster/transport/record-list'
import { recordId } from '../browser/records'
import { batchId } from './handover-requests'

const project = 'apollo'
const item = { id: recordId, revision: '1'.repeat(64) }
const previewHash = 'f'.repeat(64)
const preview = { configRevision: 1, canApply: true, previewHash }
const allowed = { id: recordId, allowed: true }
const selection = { configRevision: 1, total: 1, items: [item] }
const nodePreview = { ...preview, items: [allowed] }
const accepted = { id: batchId, acceptedAt: '2026-12-20T10:00:00Z' }
const lifecyclePreview = {
  ...preview,
  action: 'archive',
  items: [{ ...allowed, willChange: true }],
  executionOrder: [recordId],
}
const saved = {
  configRevision: 1,
  action: 'archive',
  items: [{ id: recordId, revision: '2'.repeat(64) }],
}
const queued = {
  id: batchId,
  action: 'update',
  status: 'queued',
  totalItems: 1,
  changedItems: 0,
  rejectedItems: 0,
  createdAt: accepted.acceptedAt,
  expiresAt: '2026-12-21T10:00:00Z',
}
const canceled = {
  ...queued,
  status: 'canceled',
  finishedAt: '2026-12-20T10:00:01Z',
}

export const bulkAnswers: readonly (readonly [string, unknown])[] = [
  ['selectRecords', selection],
  ['previewRecordBatchNodeAction', nodePreview],
  ['applyRecordBatchNodeAction', accepted],
  ['previewRecordBatchLifecycle', lifecyclePreview],
  ['applyRecordBatchLifecycle', saved],
  ['createRecordBatch', queued],
  ['listRecordBatches', { items: [queued] }],
  ['cancelRecordBatch', canceled],
]

export async function callBulk(token: Token, signal: Cancellation) {
  const jobs = connectBatchJobs(token)
  const { node, lifecycle } = connectDirectBatches(token)
  const common = { expectedConfigRevision: 1, items: [item] }
  const request = { ...common, action: 'archive' as const }
  const command = {
    expectedConfigRevision: 1,
    items: [
      {
        ...item,
        action: 'confirm' as const,
        attempt: 1,
        nodeId: 'plan',
        values: { scope: 'Design' },
      },
    ],
  }
  expect(
    await jobs.selectRecords(project, { typeIds: ['story'] }, signal),
  ).toStrictEqual(selection)
  expect(await node.preview(project, command, signal)).toStrictEqual(
    nodePreview,
  )
  expect(
    await node.apply(project, 'node-key', command, previewHash),
  ).toStrictEqual(accepted)
  expect(await lifecycle.preview(project, request, signal)).toStrictEqual(
    lifecyclePreview,
  )
  expect(
    await lifecycle.apply(project, 'archive-key', request, previewHash),
  ).toStrictEqual(saved)
  expect(
    await jobs.createRecordBatch(project, {
      ...common,
      action: 'update',
      assigneeIds: ['maya'],
    }),
  ).toStrictEqual(queued)
  expect(await jobs.listRecordBatches(project, signal)).toStrictEqual([queued])
  expect(await jobs.cancelRecordBatch(project, batchId)).toStrictEqual(canceled)
}

const { signal } = new AbortController()
const base = { expectedConfigRevision: 1, items: [item] }
const jobs = connectBatchJobs(() => 'csrf')
const direct = connectDirectBatches(() => 'csrf')

it('rejects malformed requests, mixed changes and unsupported background verbs before sending', async () => {
  const sent = vi.fn()
  vi.stubGlobal('fetch', sent)
  const change = { ...base, values: { x: 1 } }
  for (const input of [
    base,
    { ...change, items: [{ ...item, title: 'Other' }] },
    { ...change, items: [item, item] },
    { ...change, items: [{ ...item, id: recordId.toUpperCase() }] },
    { ...change, previewHash },
    {
      ...change,
      values: { invalid: { startDate: 'today', endDate: 'later' } },
      assigneeIds: [],
    },
  ]) {
    await expect(direct.update.preview(project, input, signal)).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  }
  const node = {
    ...item,
    nodeId: 'review',
    attempt: 1,
    action: 'return' as const,
    targetNodeId: 'plan',
    reason: 'Change',
  }
  for (const part of [
    { ...node, reason: ' ' },
    { ...node, attempt: 0 },
    { ...node, values: { hidden: null } },
    { ...node, action: 'confirm' as const },
  ]) {
    await expect(
      direct.node.preview(project, { ...base, items: [part] }, signal),
    ).rejects.toThrow('TRANSPORT_BODY')
  }
  await expect(
    direct.lifecycle.apply(
      project,
      'key',
      { ...base, action: 'recover' },
      'bad',
    ),
  ).rejects.toThrow('TRANSPORT_BODY')
  const invalid = { ...base, action: 'archive' as const, status: 'done' }
  await expect(jobs.createRecordBatch(project, invalid)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  await expect(
    jobs.createRecordBatch(project, { ...base, action: 'update' }),
  ).rejects.toThrow('TRANSPORT_BODY')
  expect(sent).not.toHaveBeenCalled()
})

it('rejects inconsistent preview identity, decision fields, execution order and hashes', async () => {
  for (const problem of [
    { configRevision: 2 },
    { items: [{ ...allowed, id: batchId }] },
    { items: [allowed, allowed] },
    { items: [{ ...allowed, willArchive: 'yes' }] },
    { items: [{ ...allowed, allowed: false }] },
    {
      items: [
        {
          ...allowed,
          fieldErrors: [
            {
              code: 'invalid_fields',
              message: 'Invalid',
              fieldId: 'x',
              property: 'title',
            },
          ],
        },
      ],
    },
    { previewHash: undefined },
  ]) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ ...nodePreview, ...problem })),
    )
    await expect(
      direct.update.preview(project, { ...base, assigneeIds: [] }, signal),
    ).rejects.toThrow()
  }
  for (const problem of [
    { action: 'restore' },
    { executionOrder: [batchId] },
    { executionOrder: [recordId, recordId] },
    { items: [{ ...allowed, willChange: true }] },
  ]) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(
        Response.json({ ...nodePreview, action: 'archive', ...problem }),
      ),
    )
    await expect(
      direct.lifecycle.preview(project, { ...base, action: 'archive' }, signal),
    ).rejects.toThrow()
  }
})
