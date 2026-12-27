import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import { connectHandover } from '@aster/transport/members'
import { recordId } from '../browser/records'

export const batchId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92'
const project = 'apollo'
const people = { memberId: 'liam', successorId: 'maya' }
const input = {
  ...people,
  kinds: ['roles' as const, 'nodeOwners' as const],
  typeIds: ['story'],
}
const blocked = { id: recordId, code: 'record_archived', message: 'Archived' }
const preview = {
  assigneeItems: 0,
  roleItems: 4,
  nodeOwnerItems: 1,
  soleActiveNodeItems: 1,
  hiddenItems: 2,
  blockedItems: 1,
  eligibleItems: 3,
  rejections: [blocked],
  previewHash: 'd'.repeat(64),
}
const start = { ...input, previewHash: preview.previewHash }
const queued = {
  id: batchId,
  action: 'update',
  handover: true,
  status: 'queued',
  totalItems: 3,
  changedItems: 0,
  rejectedItems: 0,
  createdAt: '2026-12-20T10:00:00Z',
  expiresAt: '2026-12-21T10:00:00Z',
}
const completed = {
  ...queued,
  status: 'completed',
  changedItems: 1,
  rejectedItems: 2,
  finishedAt: '2026-12-20T10:01:00Z',
}
const rejected = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e93',
  code: 'stale_revision',
  message: 'Changed',
}
export const handoverAnswers: readonly (readonly [string, unknown])[] = [
  ['previewMemberHandover', preview],
  ['createMemberHandover', queued],
  ['getRecordBatch', completed],
  ['listRecordBatchRejections', { items: [rejected] }],
]

export async function callHandover(token: Token, signal: Cancellation) {
  const client = connectHandover(token)
  expect(
    await client.previewMemberHandover(project, input, signal),
  ).toStrictEqual(preview)
  expect(await client.createMemberHandover(project, start)).toStrictEqual(
    queued,
  )
  expect(await client.getRecordBatch(project, batchId, signal)).toStrictEqual(
    completed,
  )
  expect(
    await client.listRecordBatchRejections(project, batchId, signal),
  ).toStrictEqual([rejected])
}

const { signal } = new AbortController()
const api = connectHandover(() => 'csrf')

it('checks the two handover inputs before sending and admits a hash only on start', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const invalid of [
    start,
    { ...input, successorId: people.memberId },
    { ...input, typeIds: [] },
    { ...input, typeIds: ['story', 'story'] },
    { ...input, typeIds: Array.from({ length: 101 }, (_, i) => String(i)) },
    { ...input, kinds: [] },
    { ...input, kinds: ['roles' as const, 'roles' as const] },
  ]) {
    await expect(
      api.previewMemberHandover(project, invalid, signal),
    ).rejects.toThrow('TRANSPORT_BODY')
  }
  for (const invalid of [
    { ...start, previewHash: '' },
    { ...start, previewHash: 'F'.repeat(64) },
    { ...start, extra: false },
  ]) {
    await expect(api.createMemberHandover(project, invalid)).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  }
  await expect(api.getRecordBatch(project, 'wrong', signal)).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
})

it('rejects malformed preview counts, batch identity and rejection details', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const change of [
    { eligibleItems: -1 },
    { hiddenItems: '2' },
    { blockedItems: 0 },
    { soleActiveNodeItems: null },
    { previewHash: 'short' },
    { rejections: [{ ...blocked, title: 'Private' }] },
    { extra: false },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...preview, ...change }))
    await expect(
      api.previewMemberHandover(project, people, signal),
    ).rejects.toThrow()
  }
  for (const change of [
    { id: recordId },
    { action: 'delete' },
    { handover: false },
    { status: 'unknown' },
    { changedItems: 2 },
    { rejectedItems: 1 },
    { finishedAt: 'later' },
    { errorCode: 123 },
    { extra: false },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...completed, ...change }))
    await expect(api.getRecordBatch(project, batchId, signal)).rejects.toThrow()
  }
  for (const change of [
    { id: recordId.toUpperCase() },
    { message: null },
    { code: false },
    { extra: true },
  ]) {
    send.mockResolvedValueOnce(
      Response.json({ items: [{ ...rejected, ...change }] }),
    )
    await expect(
      api.listRecordBatchRejections(project, batchId, signal),
    ).rejects.toThrow()
  }
})

it('offers another preview only for a changed or empty handover', async () => {
  for (const code of [
    'invalid_handover_preview',
    'handover_empty',
    'record_batch_busy',
  ]) {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ code, message: '' }, { status: 409 })),
    )
    await expect(
      api.createMemberHandover(project, start),
    ).rejects.toMatchObject({
      code,
      recovery: code === 'record_batch_busy' ? null : 'repreview',
    })
  }
})
