import { afterEach, expect, it, vi } from 'vitest'
import { openArchive } from '../../apps/web/src/server/archive'
import { openItem } from '../../apps/web/src/server/item'
import { members, record, recordId, recordForm } from '../browser/records'
import { member } from '../browser/session'

const { signal } = new AbortController()
const project = '/open/v1/projects/apollo'
const archive = project + '/records/archived'
const bin = project + '/record-recycle-bin'
const when = '2026-12-26T09:00:00Z'
const item = { ...record, archivedAt: when }
const other = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92'
const deleted = {
  id: recordId,
  title: item.title,
  typeId: item.typeId,
  displayCode: item.displayCode,
  revision: 'a'.repeat(64),
  deletedByMemberId: 'liam',
  deletedAt: when,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function serve(...answers: Response[]) {
  const sent: { path: string; body: unknown }[] = []
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    const answer = answers[sent.length]
    const body: unknown =
      typeof init.body === 'string' ? JSON.parse(init.body) : undefined
    sent.push({ path, body })
    if (!answer) throw new Error('ARCHIVE_REQUEST')
    return Promise.resolve(answer)
  })
  const server = {
    token: () => member.csrfToken,
    guard: <Value>(answer: Promise<Value>) => answer,
    checkRights: () => Promise.resolve(),
  }
  return { api: openArchive(server), records: openItem(server), sent }
}

const place = { projectId: 'apollo', recordId }
const missing = () =>
  Response.json(
    { code: 'record_not_found', message: 'Missing' },
    { status: 404 },
  )

it('reads an archived item like any other and says when one is missing', async () => {
  const path = project + '/records/' + recordId
  const { records, sent } = serve(
    Response.json({ ...item, statusColor: 'purple' }),
    Response.json({ ...recordForm, lifecycleActions: ['unarchive', 'delete'] }),
    Response.json({ items: members }),
    missing(),
    missing(),
    Response.json({ items: members }),
  )
  expect(await records.read(place, signal)).toMatchObject({
    record: { id: recordId, archivedAt: when, statusColor: 'purple' },
    lifecycleActions: ['unarchive', 'delete'],
  })
  expect(await records.read(place, signal)).toBeNull()
  const paths = [path, path + '/detail-form', project + '/members']
  expect(sent.map((one) => one.path)).toEqual([...paths, ...paths])
})

it('reads the full active item with its form and members', async () => {
  const { records, sent } = serve(
    Response.json(record),
    Response.json({ ...recordForm, lifecycleActions: ['archive'] }),
    Response.json({ items: members }),
  )
  expect(await records.read(place, signal)).toMatchObject({
    record: { id: recordId, revision: record.revision },
    lifecycleActions: ['archive'],
    followed: false,
    members: members.map(({ id }) => ({ id })),
  })
  expect(sent.map(({ path }) => path)).toEqual([
    project + '/records/' + recordId,
    project + '/records/' + recordId + '/detail-form',
    project + '/members',
  ])
})

it('offers undo only from a matching recoverable entry and uses the deletion revision', async () => {
  const { records, sent } = serve(
    Response.json({ items: [{ ...deleted, id: other }], nextCursor: 'older' }),
    Response.json({ items: [deleted], nextCursor: 'older' }),
    Response.json({ ...deleted, revision: item.revision }),
  )
  expect(await records.tombstone(place, signal)).toBeNull()
  const entry = await records.tombstone(place, signal)
  if (!entry) throw Error('MISSING_ENTRY')
  expect(await records.recover(place, entry.revision)).toMatchObject({
    revision: item.revision,
  })
  expect(sent).toEqual([
    { path: bin + '?limit=100' },
    { path: bin + '?limit=100' },
    {
      path: bin + '/' + recordId + ':restore',
      body: { revision: deleted.revision },
    },
  ])
})

it('lists every archived item with its date and who archived it', async () => {
  const page = {
    items: [item, { ...item, id: other, archivedByMemberId: 'liam' }],
    nextCursor: 'later',
  }
  const { api, sent } = serve(
    Response.json(page),
    Response.json({ items: members }),
  )
  const result = await api.list('apollo', 'archived', 'start', signal)
  const row = {
    id: recordId,
    title: item.title,
    displayCode: item.displayCode,
    typeId: item.typeId,
    at: when,
    // An automation archived the first one.
    actor: undefined,
    revision: item.revision,
  }
  expect(result).toStrictEqual({
    nextCursor: 'later',
    items: [
      row,
      {
        ...row,
        id: other,
        actor: members.find(({ id }) => id === 'liam')?.name,
      },
    ],
  })
  expect(sent).toEqual([
    { path: archive + '?cursor=start' },
    { path: project + '/members' },
  ])
})

it('reports a forbidden restore for the item and hides an inaccessible bin', async () => {
  const { api, sent } = serve(
    Response.json({ code: 'forbidden', message: '' }, { status: 403 }),
    Response.json(
      { code: 'project_admin_required', message: '' },
      { status: 403 },
    ),
  )
  expect(await api.restore('apollo', 'archived', item)).toBe('forbidden')
  expect(await api.list('apollo', 'deleted', undefined, signal)).toBeNull()
  expect(sent).toEqual([
    {
      path: project + '/records/' + recordId + ':restore',
      body: { revision: item.revision },
    },
    { path: bin },
  ])
})

it('recovers with the tombstone revision and keeps the prior archive state', async () => {
  const entry = { ...deleted, archivedAt: when }
  const { api, sent } = serve(
    Response.json({ items: [entry] }),
    Response.json({ items: members }),
    Response.json({ ...entry, revision: item.revision }),
  )
  const page = await api.list('apollo', 'deleted', undefined, signal)
  expect(page?.items).toStrictEqual([
    {
      id: recordId,
      title: deleted.title,
      displayCode: deleted.displayCode,
      typeId: deleted.typeId,
      at: deleted.deletedAt,
      actor: 'Liam Chen',
      revision: deleted.revision,
    },
  ])
  const row = page?.items.at(0)
  if (!row) throw new Error('ARCHIVE_ITEM')
  expect(await api.restore('apollo', 'deleted', row)).toMatchObject({
    archivedAt: when,
  })
  expect(sent).toEqual([
    { path: bin },
    { path: project + '/members' },
    {
      path: bin + '/' + recordId + ':restore',
      body: { revision: deleted.revision },
    },
  ])
})

it('keeps a blocked recovery distinct from a blocked unarchive and a stale decision', async () => {
  function refused(code: string) {
    return Response.json({ code, message: '' }, { status: 409 })
  }
  const { api, sent } = serve(
    refused('record_unarchive_blocked'),
    refused('record_restore_blocked'),
    refused('stale_revision'),
  )
  expect(await api.restore('apollo', 'archived', item)).toBe('unarchiveBlocked')
  expect(await api.restore('apollo', 'deleted', deleted)).toBe('restoreBlocked')
  expect(await api.restore('apollo', 'archived', item)).toBe('stale')
  expect(sent[0]).toEqual({
    path: project + '/records/' + recordId + ':restore',
    body: { revision: item.revision },
  })
})
