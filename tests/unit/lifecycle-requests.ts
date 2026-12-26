import { expect } from 'vitest'
import type { connectLifecycle } from '@aster/transport/records'
import { record, recordId } from '../browser/records'

const projectId = 'apollo'
const place = { projectId, recordId }
const { revision, typeId, title, displayCode } = record
const reason = { id: 'replaced', name: 'Replaced' }
const terminationReasons = [
  reason,
  { id: 'retired', name: 'Other', disabled: true },
]
const at = '2026-12-21T12:00:00Z'
const memberId = 'maya'
const note = 'Waiting for budget'
const frozen = { at, memberId, note }
const terminated = { ...frozen, reasonId: reason.id }
const archived = { ...record, archivedAt: at }
const follower = { memberId, name: 'Maya Patel', followedAt: at }
const event = {
  id: 'e6',
  recordId,
  type: 'work_item.archived',
  occurredAt: at,
  actor: { id: memberId, name: follower.name, kind: 'member' },
  data: { archivedAt: at },
}
const deleted = {
  id: recordId,
  typeId,
  title,
  displayCode,
  deletedAt: at,
  deletedByMemberId: memberId,
  revision: '2'.repeat(64),
}
const restored = { ...deleted, revision: '3'.repeat(64) }
const cursor = 'a+b'
const page = (item: object) => ({ items: [item], nextCursor: 'next' })

export const lifecycleAnswers: [string, unknown][] = [
  [
    'getProjectRecordSchema',
    {
      configRevision: 4,
      types: [
        {
          id: typeId,
          key: typeId,
          name: 'Story',
          isTask: false,
          visibility: 'project',
          fields: [],
          workflows: [],
          terminationReasons,
        },
      ],
      relations: [],
    },
  ],
  ['listRecordFollowers', page(follower)],
  ['freezeRecord', { ...record, freeze: frozen }],
  ['unfreezeRecord', record],
  ['terminateRecord', { ...record, termination: terminated }],
  ['resumeRecord', record],
  ['archiveRecord', archived],
  ['restoreRecord', record],
  ['listArchivedRecords', page(archived)],
  ['queryRecordHistory', page(event)],
  ['listRecordRecycleBin', page(deleted)],
  ['restoreRecordFromRecycleBin', restored],
]

// Check the exact inputs in addition to the contract's required and permitted keys.
export function lifecycleRequest(
  id: string,
  init: RequestInit,
  body: Record<string, unknown> | undefined,
) {
  switch (id) {
    case 'followWorkItem':
    case 'unfollowWorkItem':
    case 'deleteRecord':
      expect(init.body, id).toBeNull()
      expect(new Headers(init.headers).has('Content-Type'), id).toBe(false)
      return id === 'deleteRecord' ? [['revision', revision]] : []
    case 'listRecordFollowers':
    case 'listArchivedRecords':
    case 'listRecordRecycleBin':
      return [['cursor', cursor]]
    case 'freezeRecord':
      expect(body).toStrictEqual({ revision, note })
      break
    case 'terminateRecord':
      expect(body).toStrictEqual({ revision, note, reasonId: reason.id })
      break
    case 'unfreezeRecord':
    case 'resumeRecord':
    case 'archiveRecord':
    case 'restoreRecord':
      expect(body, id).toStrictEqual({ revision })
      break
    case 'queryRecordHistory':
      expect(body).toStrictEqual({
        recordIds: [recordId],
        eventTypes: ['work_item.archived'],
        cursor,
      })
      break
    case 'restoreRecordFromRecycleBin':
      expect(body).toStrictEqual({ revision: deleted.revision })
      break
  }
  return []
}

export async function exerciseLifecycle(
  api: ReturnType<typeof connectLifecycle>,
  signal: AbortSignal,
) {
  expect(await api.getProjectRecordSchema(projectId, signal)).toEqual({
    configRevision: 4,
    types: [{ id: typeId, terminationReasons }],
  })
  await api.followWorkItem(place)
  expect(await api.listRecordFollowers(place, cursor, signal)).toEqual(
    page(follower),
  )
  await api.unfollowWorkItem(place)
  expect((await api.freezeRecord(place, { revision, note })).freeze).toEqual(
    frozen,
  )
  expect((await api.unfreezeRecord(place, { revision })).freeze).toBeUndefined()
  expect(
    (await api.terminateRecord(place, { revision, reasonId: reason.id, note }))
      .termination,
  ).toEqual(terminated)
  expect(
    (await api.resumeRecord(place, { revision })).termination,
  ).toBeUndefined()
  expect((await api.archiveRecord(place, { revision })).archivedAt).toBe(at)
  expect(
    await api.listArchivedRecords(projectId, cursor, signal),
  ).toMatchObject({
    items: [{ id: recordId, archivedAt: at, revision }],
    nextCursor: 'next',
  })
  expect(
    await api.queryArchiveHistory(projectId, [recordId], cursor, signal),
  ).toEqual(page(event))
  expect(
    (await api.restoreRecord(place, { revision })).archivedAt,
  ).toBeUndefined()
  await api.deleteRecord(place, revision)
  expect(await api.listRecordRecycleBin(projectId, cursor, signal)).toEqual(
    page(deleted),
  )
  expect(
    await api.restoreRecordFromRecycleBin(place, {
      revision: deleted.revision,
    }),
  ).toEqual(restored)
}
