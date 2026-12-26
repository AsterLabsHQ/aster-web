import { afterEach, expect, it, vi } from 'vitest'
import { openArchive } from '../../apps/web/src/server/archive'
import { openRecords } from '../../apps/web/src/server/records'
import { members, record, recordId, recordForm } from '../browser/records'
import { member } from '../browser/session'

const { signal } = new AbortController()
const project = '/open/v1/projects/apollo'
const archive = project + '/records/archived'
const bin = project + '/record-recycle-bin'
const when = '2026-12-26T09:00:00Z'
const item = { ...record, archivedAt: when }
const grant = { id: recordId, actions: ['unarchive'], writableFieldIds: [] }
const other = '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92'
const event = {
  id: 'first',
  recordId,
  type: 'work_item.archived',
  occurredAt: when,
  actor: { id: 'liam', name: 'Liam Chen', kind: 'member' },
  data: { archivedAt: when },
}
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
  return { api: openArchive(server), records: openRecords(server), sent }
}

const place = { projectId: 'apollo', recordId }
const missing = () =>
  Response.json(
    { code: 'record_not_found', message: 'Missing' },
    { status: 404 },
  )

it('reads an archived snapshot by cursor only when the detail form is visible', async () => {
  const { records, sent } = serve(
    missing(),
    Response.json({ ...recordForm, lifecycleActions: ['unarchive'] }),
    Response.json({ items: members }),
    Response.json({ items: [{ ...item, id: other }], nextCursor: 'older' }),
    Response.json({ items: [item] }),
    missing(),
    missing(),
    Response.json({ items: members }),
  )
  expect(await records.read(place, signal)).toMatchObject({
    record: { id: recordId, archivedAt: when, revision: item.revision },
    lifecycleActions: ['unarchive'],
  })
  expect(await records.read(place, signal)).toBeNull()
  expect(sent.filter(({ path }) => path.startsWith(archive))).toEqual([
    { path: archive },
    { path: archive + '?cursor=older' },
  ])
})

it('offers undo only from a matching recoverable entry and uses the deletion revision', async () => {
  const { records, sent } = serve(
    Response.json({ items: [{ ...deleted, id: other }] }),
    Response.json({ items: [], nextCursor: 'next' }),
    Response.json({ items: [deleted] }),
    Response.json({ ...deleted, revision: item.revision }),
  )
  expect(await records.tombstone(place, signal)).toBeNull()
  const entry = await records.tombstone(place, signal)
  if (!entry) throw Error('MISSING_ENTRY')
  expect(await records.recover(place, entry.revision)).toMatchObject({
    revision: item.revision,
  })
  expect(sent).toEqual([
    { path: bin },
    { path: bin },
    { path: bin + '?cursor=next' },
    {
      path: bin + '/' + recordId + ':restore',
      body: { revision: deleted.revision },
    },
  ])
})

it('joins each page to its rights and finds the actor of this archive across history pages', async () => {
  const page = { items: [item, { ...item, id: other }], nextCursor: 'later' }
  const rights = {
    configRevision: 2,
    items: [grant, { ...grant, id: other, actions: [] }],
  }
  const { api, sent } = serve(
    Response.json(page),
    Response.json(rights),
    Response.json({ items: [], nextCursor: 'events' }),
    Response.json({
      items: [
        event,
        {
          ...event,
          id: 'second',
          recordId: other,
          actor: { id: 'bot', name: 'Review bot', kind: 'application' },
        },
        {
          ...event,
          id: 'old',
          actor: { id: 'bot', name: 'Review bot' },
          data: { archivedAt: '2025-11-28T11:30:00Z' },
        },
      ],
    }),
  )
  const result = await api.list('apollo', 'archived', 'start', signal)
  expect(result).toMatchObject({
    nextCursor: 'later',
    items: [
      {
        id: recordId,
        canRestore: true,
        actor: 'Liam Chen',
        at: when,
        revision: item.revision,
      },
      { id: other, canRestore: false, actor: 'Review bot', at: when },
    ],
  })
  const ids = { recordIds: [recordId, other] }
  const search = { ...ids, eventTypes: ['work_item.archived'] }
  const history = project + '/records:query-history'
  expect(sent).toEqual([
    { path: archive + '?cursor=start' },
    { path: project + '/records:capabilities', body: ids },
    { path: history, body: search },
    { path: history, body: { ...search, cursor: 'events' } },
  ])
})

it('hides an item that is no longer visible and a bin the reader cannot open', async () => {
  const { api } = serve(
    Response.json({ items: [item] }),
    Response.json({
      configRevision: 1,
      items: [{ ...grant, actions: [], code: 'record_not_found' }],
    }),
    Response.json({ items: [] }),
    Response.json(
      { code: 'project_admin_required', message: '' },
      { status: 403 },
    ),
  )
  expect(await api.list('apollo', 'archived', undefined, signal)).toEqual({
    items: [],
  })
  expect(await api.list('apollo', 'deleted', undefined, signal)).toBeNull()
})

it('recovers with the tombstone revision and keeps the prior archive state', async () => {
  const entry = { ...deleted, archivedAt: when }
  const { api, sent } = serve(
    Response.json({ items: [entry] }),
    Response.json({ items: members }),
    Response.json({ ...entry, revision: item.revision }),
  )
  const page = await api.list('apollo', 'deleted', undefined, signal)
  expect(page?.items).toMatchObject([
    { actor: 'Liam Chen', canRestore: true, revision: deleted.revision },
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
