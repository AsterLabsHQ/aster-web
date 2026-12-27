import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import { connectPanoramas } from '@aster/transport/panoramas'
import { recordId } from '../browser/records'
import { projects } from '../browser/session'

const spaceId = 'design'
const viewId = 'stories'
const revision = '1'.repeat(64)
const pair = { projectId: 'apollo', typeId: 'story' }
const column = {
  id: 'cost',
  name: 'Effort',
  mappings: [{ ...pair, fieldId: 'effort' }],
}
const input = {
  name: 'Launch',
  spaceId,
  visibility: 'shared',
  scope: 'fixed',
  sources: [
    { ...pair, filter: { fieldId: 'urgent', operator: 'eq', value: true } },
  ],
  columns: [column],
} as const
const settings = {
  ...input,
  id: viewId,
  accessMode: 'restricted',
  revision,
  canEdit: true,
  canDelete: true,
  canManageAccess: true,
  columns: [{ ...column, operationsKind: 'number' }],
  defaultOperations: { sortColumnId: column.id },
  workloadTimelineDefaults: { scope: 'team', memberIds: ['maya'] },
}
const edit = { name: 'Release', revision }
const updated = { ...settings, name: edit.name, revision: '2'.repeat(64) }
const query = {
  search: 'launch',
  filter: { all: [{ fieldId: column.id, operator: 'gt', value: 2 }] },
  groupColumnId: column.id,
  sortColumnId: column.id,
  sortDirection: 'desc',
  limit: 1,
  cursor: 'prior',
} as const
const time = '2026-12-27T09:00:00Z'
const item = {
  project: projects[0],
  spaceName: 'Design',
  typeName: 'Story',
  statusName: 'Done',
  statusCategory: 'done',
  statusColor: 'green',
  displayValues: { cost: '3.20' },
  groupValue: '3.2',
  record: {
    id: recordId,
    typeId: pair.typeId,
    title: 'Launch the survey',
    status: 'done',
    assigneeIds: [],
    values: { cost: 3.2 },
    revision,
    createdAt: time,
    canEdit: true,
  },
}
const page = { items: [item], viewRevision: '3'.repeat(64), nextCursor: 'more' }
const removeRecords = [{ projectId: pair.projectId, recordId }]
const change = { revision: updated.revision, removeRecords }
const removed = { ...updated, revision: '4'.repeat(64) }
const groups = [{ id: 'experts', name: 'Reviewers', active: true, revision: 5 }]
const access = {
  mode: 'restricted',
  revision: '5'.repeat(64),
  grants: [{ memberId: 'maya', role: 'collaborator' }],
  groupGrants: [{ groupId: 'experts', role: 'viewer' }],
} as const
const policy = { ...access, groupGrants: [] }
const restricted = { ...policy, revision: '6'.repeat(64) }
const restore = { revision: '7'.repeat(64) }
const bin = {
  items: [
    {
      id: viewId,
      name: edit.name,
      visibility: input.visibility,
      ...restore,
      deletedAt: time,
    },
  ],
}
export const panoramaAnswers: readonly (readonly [string, unknown])[] = [
  ['listPanoramaViews', { items: [settings] }],
  ['createPanoramaView', settings],
  ['getPanoramaView', { ...settings, extra: 'strip' }],
  ['updatePanoramaView', updated],
  ['queryPanoramaViewRecords', page],
  ['updatePanoramaViewMembership', removed],
  ['listSpacePermissionGroups', { items: groups }],
  ['getPanoramaViewAccess', access],
  ['updatePanoramaViewAccess', restricted],
  ['listPanoramaViewRecycleBin', bin],
  ['restorePanoramaViewFromRecycleBin', removed],
]

const bodies = new Map<string, unknown>([
  ['createPanoramaView', input],
  ['updatePanoramaView', edit],
  ['queryPanoramaViewRecords', query],
  ['updatePanoramaViewMembership', change],
  ['updatePanoramaViewAccess', policy],
  ['restorePanoramaViewFromRecycleBin', restore],
])
export function panoramaRequest(
  id: string,
  body: Record<string, unknown> | undefined,
) {
  if (id === 'deletePanoramaView') return [['revision', removed.revision]]
  if (id === 'listPanoramaViewRecycleBin')
    return [
      ['limit', '20'],
      ['cursor', 'a+b'],
    ]
  if (!bodies.has(id)) return undefined
  expect(body).toStrictEqual(bodies.get(id))
  return []
}
export async function callPanoramas(token: Token, signal: Cancellation) {
  const api = connectPanoramas(token)
  expect(await api.createPanoramaView(input)).toStrictEqual(settings)
  expect(await api.listPanoramaViews(signal)).toStrictEqual([settings])
  expect(await api.getPanoramaView(viewId, signal)).toStrictEqual(settings)
  expect(await api.updatePanoramaView(viewId, edit)).toStrictEqual(updated)
  expect(
    await api.queryPanoramaViewRecords(viewId, query, signal),
  ).toStrictEqual(page)
  expect(await api.updatePanoramaViewMembership(viewId, change)).toStrictEqual(
    removed,
  )
  expect(await api.listSpacePermissionGroups(spaceId, signal)).toStrictEqual(
    groups,
  )
  expect(await api.getPanoramaViewAccess(viewId, signal)).toStrictEqual(access)
  expect(await api.updatePanoramaViewAccess(viewId, policy)).toStrictEqual(
    restricted,
  )
  await api.deletePanoramaView(viewId, removed.revision)
  expect(
    await api.listPanoramaViewRecycleBin(
      spaceId,
      { cursor: 'a+b', limit: 20 },
      signal,
    ),
  ).toStrictEqual(bin)
  expect(
    await api.restorePanoramaViewFromRecycleBin(spaceId, viewId, restore),
  ).toStrictEqual(removed)
}

const api = connectPanoramas(() => 'csrf')
const { signal } = new AbortController()
it('rejects invalid mapped operations, grants, membership and view preconditions before sending', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const duplicate = { ...input, sources: [...input.sources, ...input.sources] }
  const hidden = { ...edit, sources: [{ ...pair, unavailable: true }] }
  const both = { ...change, addRecords: removeRecords }
  const repeated = { ...access, grants: [...access.grants, ...access.grants] }
  for (const run of [
    () => api.createPanoramaView(duplicate),
    () =>
      api.createPanoramaView({
        ...input,
        sources: [
          {
            ...pair,
            filter: {
              all: [
                {
                  fieldId: 'owner',
                  operator: 'eq',
                  includeCurrentMember: true,
                },
              ],
            },
          },
        ],
      }),
    () =>
      api.updatePanoramaView(viewId, {
        ...edit,
        sources: [
          {
            ...pair,
            filter: { property: 'title', operator: 'eq', value: 'x' },
          },
        ],
      }),
    () => api.updatePanoramaView(viewId, hidden),
    () =>
      api.queryPanoramaViewRecords(viewId, { sortDirection: 'asc' }, signal),
    () => api.queryPanoramaViewRecords(viewId, { filter: { all: [] } }, signal),
    () => api.updatePanoramaViewMembership(viewId, both),
    () => api.updatePanoramaViewAccess(viewId, repeated),
    () => api.deletePanoramaView(viewId, 'stale'),
  ])
    await expect(run()).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
})

it('verifies settings, mapped values, grants and the recycle bin before publishing answers', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const patch of [
    { id: 'another' },
    { accessMode: undefined },
    { columns: [{ ...column, unknown: true }] },
    { columns: [{ ...column, operationsKind: 'other' }] },
    { defaultOperations: { filter: { fieldId: column.id, operator: 'eq' } } },
    { workloadTimelineDefaults: { memberIds: ['maya'] } },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...settings, ...patch }))
    await expect(api.getPanoramaView(viewId, signal)).rejects.toThrow()
  }
  for (const patch of [
    { project: undefined },
    { displayValues: { cost: 3 } },
    { statusCategory: 'archived' },
  ]) {
    send.mockResolvedValueOnce(
      Response.json({ ...page, items: [{ ...item, ...patch }] }),
    )
    await expect(
      api.queryPanoramaViewRecords(viewId, query, signal),
    ).rejects.toThrow()
  }
  send.mockResolvedValueOnce(
    Response.json({ ...access, groupGrants: undefined }),
  )
  await expect(api.getPanoramaViewAccess(viewId, signal)).rejects.toThrow()
  send.mockResolvedValueOnce(Response.json({ ...bin, extra: true }))
  await expect(
    api.listPanoramaViewRecycleBin(spaceId, {}, signal),
  ).rejects.toThrow()
})

it('distinguishes stale settings from a stale cross-project cursor', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const problem = (code: string) =>
    Response.json({ code, message: 'changed' }, { status: 409 })
  send.mockResolvedValueOnce(problem('stale_panorama_view_revision'))
  await expect(api.updatePanoramaView(viewId, edit)).rejects.toMatchObject({
    recovery: 'diff',
  })
  send.mockResolvedValueOnce(problem('stale_query_cursor'))
  await expect(
    api.queryPanoramaViewRecords(viewId, query, signal),
  ).rejects.toMatchObject({ recovery: 'rebuild' })
})
