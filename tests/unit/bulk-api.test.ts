import { afterEach, expect, it, vi } from 'vitest'
import { connectRecordList } from '@aster/transport/record-list'
import { openBulk } from '../../apps/web/src/server/bulk'
import { recordId as id } from '../browser/records'

const token = () => 'csrf'
const api = openBulk({
  token,
  guard: (answer) => answer,
  checkRights: () => Promise.resolve(),
})
const { signal } = new AbortController()
const project = 'apollo'
const item = { id, revision: 'a'.repeat(64) }
const jobId = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e94'
const base = { expectedConfigRevision: 4, items: [item] }
const previewHash = '1'.repeat(64)
const configRevision = 4
const allowed = { id, allowed: true }
const ok = { configRevision, canApply: true, previewHash, items: [allowed] }
const job = {
  id: jobId,
  action: 'transition',
  status: 'completed',
  totalItems: 2,
  changedItems: 1,
  rejectedItems: 1,
  createdAt: '2026-12-21T10:00:00Z',
  expiresAt: '2026-12-22T10:00:00Z',
}

function serve(...answers: Response[]) {
  const sent: { address: string; body: unknown; key: string | null }[] = []
  vi.stubGlobal('fetch', (address: string, init: RequestInit) => {
    sent.push({
      address,
      body:
        typeof init.body === 'string'
          ? (JSON.parse(init.body) as unknown)
          : undefined,
      key: new Headers(init.headers).get('Idempotency-Key'),
    })
    const answer = answers.shift()
    if (!answer) throw Error('UNEXPECTED_REQUEST')
    return Promise.resolve(answer)
  })
  return sent
}
afterEach(() => {
  vi.unstubAllGlobals()
})

it('selects without projection or paging and sends precisely the reviewed changes on confirmation', async () => {
  const selection = {
    configRevision,
    total: 1,
    items: [item],
    viewRevision: 'd'.repeat(64),
  }
  const sent = serve(
    Response.json(selection),
    Response.json(ok),
    Response.json({ configRevision, items: [item] }),
  )
  const query = {
    typeId: 'task',
    search: 'wire',
    filter: undefined,
    sorts: [],
    viewId: 'team',
    quickFilterIds: ['mine'],
  }
  expect(await api.select(project, query, signal)).toStrictEqual(selection)
  expect(sent[0]?.body).toStrictEqual({
    query: {
      typeIds: ['task'],
      search: 'wire',
      viewId: 'team',
      quickFilterIds: ['mine'],
    },
  })
  const body = {
    ...base,
    values: { severity: null, flag: false },
    assigneeIds: [],
    schedule: {},
  }
  const update = { ...body, action: 'update' as const }
  expect(await api.preview(project, update, signal)).toStrictEqual(ok)
  expect(sent).toHaveLength(2)
  expect(sent[1]).toMatchObject({ body, key: null })
  expect(
    await api.apply(project, 'attempt', update, previewHash),
  ).toStrictEqual({ items: [item] })
  expect(sent[2]).toStrictEqual({
    address: '/open/v1/projects/apollo/records/batch-update:apply',
    key: 'attempt',
    body: { ...body, previewHash },
  })
})

it('preserves submitted node attempts and treats a receipt as acceptance only', async () => {
  const node = {
    ...item,
    nodeId: 'plan',
    attempt: 3,
    action: 'return' as const,
    targetNodeId: 'draft',
    reason: 'Revise',
  }
  const command = { ...base, items: [node], action: 'node' as const }
  const sent = serve(
    Response.json({ id: jobId, acceptedAt: job.createdAt }, { status: 202 }),
    Response.json({ id: jobId, acceptedAt: 'yesterday' }, { status: 202 }),
  )
  expect(await api.apply(project, 'retry', command, previewHash)).toEqual({
    accepted: true,
  })
  expect(sent[0]?.body).toStrictEqual({ ...base, items: [node], previewHash })
  expect(await api.apply(project, 'retry', command, previewHash)).toBe('failed')
})

it('keeps lifecycle no-ops distinct, including missing revisions after loss of visibility', async () => {
  const action = 'restore'
  const sent = serve(
    Response.json({ ...ok, action }),
    Response.json({ action, configRevision, items: [{ id }] }),
    Response.json(
      { code: 'invalid_record_batch_lifecycle_preview', message: 'Expired' },
      { status: 409 },
    ),
  )
  const input = { ...base, action } as const
  expect(await api.preview(project, input, signal)).toMatchObject({
    items: [{ id, willChange: false }],
  })
  expect(await api.apply(project, 'key', input, previewHash)).toStrictEqual({
    items: [{ id }],
  })
  expect(await api.apply(project, 'key', input, previewHash)).toBe(
    'invalid_record_batch_lifecycle_preview',
  )
  expect(sent).toHaveLength(3)
  expect(sent[1]?.body).toStrictEqual({ ...input, previewHash })
})

it('separates other jobs and refuses inconsistent counts, identities and rejection lists', async () => {
  const handover = { ...job, id, action: 'update', handover: true }
  const rejected = { id, code: 'stale_revision', message: 'Read again' }
  serve(
    Response.json({ items: [job, handover] }),
    Response.json(job),
    Response.json({ items: [rejected] }),
    Response.json({ items: [{ ...rejected, extra: true }] }),
    Response.json({ ...job, rejectedItems: 2 }),
    Response.json({ ...job, id }),
  )
  expect(await api.list(project, signal)).toStrictEqual([job])
  expect(await api.read(project, jobId, signal)).toStrictEqual(job)
  expect(await api.rejections(project, jobId, signal)).toStrictEqual([
    { id, code: 'stale_revision' },
  ])
  expect(await api.rejections(project, jobId, signal)).toBe('failed')
  expect(await api.read(project, jobId, signal)).toBe('failed')
  expect(await api.cancel(project, jobId)).toBe('failed')
})

it('checks the pinned node target, attempt, return reference and scoped revision', async () => {
  const target = {
    node: { id: 'review', name: 'Review' },
    attempt: 3,
    action: 'return',
    allowed: true,
    revision: item.revision,
    returnTo: { id: 'plan', name: 'Plan' },
  }
  const row = { id, status: 'review', batchAllowed: true, targets: [] }
  const response = (node: object) =>
    Response.json({ configRevision, items: [{ ...row, nodeTargets: [node] }] })
  const list = connectRecordList(token)
  serve(response(target))
  expect(
    await list.listRecordTransitionTargets(project, [id], signal),
  ).toMatchObject({ items: [{ nodeTargets: [target] }] })
  for (const bad of [
    { attempt: 0 },
    { revision: 'short' },
    { action: 'other' },
    { returnTo: { id: 'plan' } },
  ]) {
    serve(response({ ...target, ...bad }))
    await expect(
      list.listRecordTransitionTargets(project, [id], signal),
    ).rejects.toThrow()
  }
})
