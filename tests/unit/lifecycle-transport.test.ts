import { afterEach, expect, it, vi } from 'vitest'
import { connectDefinition } from '@aster/transport/definition'
import { connectLifecycle, connectRecords } from '@aster/transport/records'
import { record, recordForm, recordId } from '../browser/records'

const { signal } = new AbortController()
const projectId = 'apollo'
const place = { projectId, recordId }
const token = () => 'csrf'
const records = connectRecords(token)
const api = connectLifecycle(token)
const definitions = connectDefinition(token)
const { revision } = record
const at = '2026-12-21T12:00:00Z'
const reason = { id: 'duplicate', name: 'Duplicate' }
const type = { id: 'story', key: 'story', name: 'Story', isTask: false }
const schema = (terminationReasons: unknown) => ({
  configRevision: 4,
  types: [
    {
      ...type,
      visibility: 'project',
      fields: [],
      workflows: [],
      terminationReasons,
    },
  ],
  relations: [],
})
const draft = (terminationReasons: unknown) => ({
  revision: 1,
  baseProjectRevision: 4,
  configuration: {
    types: [
      {
        ...type,
        fieldBindings: [],
        roleIds: [],
        workflowIds: [],
        terminationReasons,
        icon: 'book',
      },
    ],
    fields: [],
    roles: [],
    forms: [],
    workflows: [],
    relations: [],
  },
})

function answer(value: unknown, status = 200) {
  const fetch = vi.fn(() => Promise.resolve(Response.json(value, { status })))
  vi.stubGlobal('fetch', fetch)
  return fetch
}
afterEach(() => {
  vi.unstubAllGlobals()
})

it('retains the selected workflow and rejects invalid IDs or published status colors', async () => {
  const workflowId = 'review'
  answer({ ...record, workflowId, statusColor: 'brown' })
  expect(await records.readRecord(place, signal)).toMatchObject({
    workflowId,
    statusColor: 'brown',
  })
  answer({ ...record, workflowId: '../another' })
  await expect(records.readRecord(place, signal)).rejects.toThrow()
  const value = schema([reason])
  const workflows = [
    {
      id: workflowId,
      initialStatusId: 'first',
      statuses: [
        { id: 'first', name: 'First', category: 'todo', color: 'taupe' },
      ],
    },
  ]
  answer({
    ...value,
    types: value.types.map((type) => ({ ...type, workflows })),
  })
  await expect(api.getProjectRecordSchema(projectId, signal)).rejects.toThrow()
})

it('requires the member detail fields and recognizes only distinct lifecycle rights', async () => {
  const form = {
    ...recordForm,
    recordRevision: revision,
    followed: true,
    followerCount: 2,
    lifecycleActions: ['changeType', 'archive'],
  }
  answer(form)
  expect(await records.readRecordForm(place, signal)).toMatchObject({
    recordRevision: revision,
    followed: true,
    followerCount: 2,
    lifecycleActions: ['changeType', 'archive'],
  })
  for (const invalid of [
    { recordRevision: undefined },
    { recordRevision: 'A'.repeat(64) },
    { recordRevision: '1' },
    { followed: undefined },
    { followed: 0 },
    { followerCount: undefined },
    { followerCount: -1 },
    { followerCount: 1.5 },
    { lifecycleActions: undefined },
    { lifecycleActions: ['archive', 'archive'] },
    { lifecycleActions: ['copy'] },
  ]) {
    answer({ ...form, ...invalid })
    await expect(records.readRecordForm(place, signal)).rejects.toThrow()
  }
})

it('checks the same ordered reasons in the draft and in the readable schema', async () => {
  const valid = [reason, { id: 'old', name: 'Old', disabled: true }]
  answer(draft(valid))
  expect(await definitions.readDraft(projectId, signal)).toStrictEqual(
    draft(valid),
  )
  for (const invalid of [
    [reason, reason],
    [{ ...reason, id: '../other' }],
    [{ ...reason, name: '' }],
    [{ ...reason, name: 'x'.repeat(121) }],
    [{ ...reason, disabled: 'false' }],
    [{ ...reason, extra: true }],
    Array.from({ length: 31 }, (_, at) => ({ ...reason, id: String(at) })),
  ]) {
    answer(schema(invalid))
    await expect(
      api.getProjectRecordSchema(projectId, signal),
    ).rejects.toThrow()
    answer(draft(invalid))
    await expect(definitions.readDraft(projectId, signal)).rejects.toThrow()
    await expect(
      definitions.saveDraft(projectId, draft(invalid)),
    ).rejects.toThrow('TRANSPORT_BODY')
  }
})

it('rejects extra or invalid inputs before sending the request', async () => {
  const fetch = answer(record)
  const extra = { revision, note: 'Unwanted' }
  const wrong = { revision: '1' }
  await expect(api.archiveRecord(place, extra)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  await expect(api.restoreRecord(place, wrong)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  await expect(
    api.terminateRecord(place, { revision, reasonId: '' }),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    api.freezeRecord(place, { revision, note: 'x'.repeat(1001) }),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(api.restoreRecordFromRecycleBin(place, extra)).rejects.toThrow(
    'TRANSPORT_BODY',
  )
  await expect(api.deleteRecord(place, wrong.revision)).rejects.toThrow()
  for (const limit of [0, 1.5, 101])
    await expect(
      api.listRecordRecycleBin(projectId, undefined, signal, limit),
    ).rejects.toThrow()
  await expect(api.listRecordFollowers(place, '', signal)).rejects.toThrow()
  expect(fetch).not.toHaveBeenCalled()
})

it('refuses incomplete or unrelated snapshots and recycle bin entries', async () => {
  const id = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91'
  answer({ ...record, id })
  await expect(api.resumeRecord(place, { revision })).rejects.toThrow(
    'RECORD_ID',
  )
  answer({ ...record, archivedAt: 'yesterday' })
  await expect(records.readRecord(place, signal)).rejects.toThrow()
  answer({ items: [record] })
  await expect(
    api.listArchivedRecords(projectId, undefined, signal),
  ).rejects.toThrow()
  await expect(
    api.listRecordRecycleBin(projectId, undefined, signal),
  ).rejects.toThrow()
  answer({ ...record, id, deletedAt: at })
  await expect(
    api.restoreRecordFromRecycleBin(place, { revision }),
  ).rejects.toThrow('RECORD_ID')
})

it('loads the largest first recycle bin page for undo without a cursor', async () => {
  const page = { items: [], nextCursor: 'next' }
  const fetch = answer(page)
  expect(
    await api.listRecordRecycleBin(projectId, undefined, signal, 100),
  ).toEqual(page)
  expect(fetch).toHaveBeenCalledExactlyOnceWith(
    '/open/v1/projects/apollo/record-recycle-bin?limit=100',
    expect.objectContaining({ method: 'GET' }),
  )
})

it('rejects malformed follower pages', async () => {
  const follower = { memberId: 'maya', name: 'Maya', followedAt: at }
  for (const invalid of [
    { items: [follower], nextCursor: '' },
    { items: [follower], nextCursor: 'a'.repeat(513) },
    { items: [follower], extra: true },
    { items: [{ ...follower, unknown: 'y' }] },
    { items: [{ ...follower, followedAt: 'yesterday' }] },
  ]) {
    answer(invalid)
    await expect(
      api.listRecordFollowers(place, undefined, signal),
    ).rejects.toThrow()
  }
})

it('reports a revision conflict for both the query and the body precondition', async () => {
  const fetch = answer({ code: 'stale_revision', message: '' }, 409)
  const stale = { code: 'stale_revision', recovery: 'diff' }
  await expect(api.deleteRecord(place, revision)).rejects.toMatchObject(stale)
  await expect(api.unfreezeRecord(place, { revision })).rejects.toMatchObject(
    stale,
  )
  await expect(
    api.restoreRecordFromRecycleBin(place, { revision }),
  ).rejects.toMatchObject(stale)
  expect(fetch).toHaveBeenCalledTimes(3)
})
