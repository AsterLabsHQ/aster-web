import { expect, it, vi } from 'vitest'
import type { Cancellation, Token } from '@aster/transport'
import {
  connectProjectGroups,
  connectSpaceGroups,
} from '@aster/transport/groups'

export const groupId = 'reviewers'
const spaceId = 'design'
const params = { spaceId, groupId }
const department = {
  id: '01981f3e-7b52-7d3a-9c41-3f2b6a1d5e91',
  name: 'Product design',
}
const option = { ...department, key: 'product', parentKey: 'design' }
const departmentIds = [department.id]
const bindings = { departments: [department], departmentIds }
const initial = { revision: 0, adminDepartmentIds: [], memberDepartmentIds: [] }
const grants = { ...initial, adminDepartmentIds: departmentIds }
const created = { name: 'Reviewers', memberIds: ['maya'], departmentIds }
const summary = {
  id: groupId,
  spaceId,
  name: created.name,
  active: true,
  revision: 1,
}
const detail = { ...summary, ...bindings, memberIds: created.memberIds }
const update = { ...created, departmentIds: [], revision: 1, active: false }
const changed = { ...summary, ...update, revision: 2 }
const administrators = {
  id: 'admin',
  name: 'Administrators',
  memberIds: ['maya'],
  ...bindings,
}
const directory = {
  systemGroups: [
    administrators,
    { id: 'member', name: 'Members', memberIds: ['maya', 'liam'] },
  ],
  customGroups: [{ ...summary, memberCount: 2 }],
  departmentGrantRevision: 1,
}
const reference = {
  typeId: 'story',
  typeName: 'Story',
  targetKind: 'field',
  targetId: 'effort',
  targetName: 'Effort',
  permission: 'field_write',
}
const project = {
  kind: 'project',
  id: 'apollo',
  name: 'Apollo',
  state: 'current',
  revision: 4,
  references: [reference],
}
const usage = { active: true, groupId, items: [project], nextCursor: 'next' }
const projectGroups = [
  summary,
  { id: 'auditors', name: 'Auditors', active: false, revision: 3 },
]

export const groupAnswers: readonly (readonly [string, unknown])[] = [
  ['listSpaceUserGroups', directory],
  ['getSpaceUserGroup', { ...detail, extra: 'discard' }],
  ['createSpaceUserGroup', detail],
  ['updateSpaceUserGroup', changed],
  ['searchSpacePermissionGroupDepartments', { items: [option] }],
  ['getSpaceDepartmentGrants', initial],
  ['replaceSpaceDepartmentGrants', { ...grants, revision: 1 }],
  ['listSpacePermissionGroupUsage', usage],
  ['listProjectPermissionGroups', { items: projectGroups }],
]
export const groupQueries = new Map([
  ['searchSpacePermissionGroupDepartments', [['search', 'duct']]],
  [
    'listSpacePermissionGroupUsage',
    [
      ['limit', '50'],
      ['cursor', 'a+b'],
    ],
  ],
])

export async function callGroups(token: Token, signal: Cancellation) {
  const api = connectSpaceGroups(token)
  expect(await api.listSpaceUserGroups(spaceId, signal)).toStrictEqual(
    directory,
  )
  expect(await api.getSpaceUserGroup(params, signal)).toStrictEqual(detail)
  expect(await api.createSpaceUserGroup(spaceId, created)).toStrictEqual(detail)
  expect(await api.updateSpaceUserGroup(params, update)).toStrictEqual(changed)
  expect(
    await api.searchSpacePermissionGroupDepartments(spaceId, 'duct', signal),
  ).toStrictEqual([option])
  expect(await api.getSpaceDepartmentGrants(spaceId, signal)).toStrictEqual(
    initial,
  )
  expect(await api.replaceSpaceDepartmentGrants(spaceId, grants)).toStrictEqual(
    { ...grants, revision: 1 },
  )
  expect(
    await api.listSpacePermissionGroupUsage(params, 'a+b', signal),
  ).toStrictEqual(usage)
  expect(
    await connectProjectGroups(token).listProjectPermissionGroups(
      'apollo',
      signal,
    ),
  ).toStrictEqual(projectGroups)
}

const { signal } = new AbortController()
const api = connectSpaceGroups(() => 'csrf')

it('checks both rosters, new group fields and revision bounds before sending', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const invalid of [
    { ...created, active: false },
    { ...created, memberIds: ['maya', 'maya'] },
    {
      ...created,
      memberIds: Array.from({ length: 1001 }, (_, i) => String(i)),
    },
    { ...created, departmentIds: [department.id.toUpperCase()] },
    { ...created, name: '🌸'.repeat(121) },
    { ...created, name: '  ' },
  ]) {
    await expect(api.createSpaceUserGroup(spaceId, invalid)).rejects.toThrow(
      'TRANSPORT_BODY',
    )
  }
  await expect(
    api.updateSpaceUserGroup(params, { ...update, revision: 0 }),
  ).rejects.toThrow('TRANSPORT_PRECONDITION')
  await expect(
    api.replaceSpaceDepartmentGrants(spaceId, {
      ...grants,
      memberDepartmentIds: [department.id, department.id],
    }),
  ).rejects.toThrow('TRANSPORT_BODY')
  await expect(
    api.searchSpacePermissionGroupDepartments(spaceId, '', signal),
  ).rejects.toThrow()
  expect(send).not.toHaveBeenCalled()
  const name = '🌸'.repeat(120)
  send.mockResolvedValueOnce(
    Response.json({ ...detail, name }, { status: 201 }),
  )
  expect(
    await api.createSpaceUserGroup(spaceId, { ...created, name }),
  ).toMatchObject({ name })
})

it('requires named departments, counted summaries and both system groups', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  for (const fields of [
    { departments: [] },
    { departments: [{ ...department, name: '' }] },
    { departmentIds: ['01981f3e-7b52-7d3a-9c41-3f2b6a1d5e92'] },
    { id: 'another' },
    { memberIds: ['x', 'x'] },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...detail, ...fields }))
    await expect(api.getSpaceUserGroup(params, signal)).rejects.toThrow()
  }
  for (const fields of [
    { customGroups: [summary] },
    { customGroups: [{ ...summary, memberCount: -1 }] },
    { systemGroups: [administrators, administrators] },
    { departmentGrantRevision: -1 },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...directory, ...fields }))
    await expect(api.listSpaceUserGroups(spaceId, signal)).rejects.toThrow()
  }
  send.mockResolvedValueOnce(Response.json({ ...initial, extra: true }))
  await expect(api.getSpaceDepartmentGrants(spaceId, signal)).rejects.toThrow()
  send.mockResolvedValueOnce(
    Response.json({ items: [{ ...option, extra: true }] }),
  )
  await expect(
    api.searchSpacePermissionGroupDepartments(spaceId, 'duct', signal),
  ).rejects.toThrow()
})

it('keeps an empty usage page with a cursor and rejects unknown references', async () => {
  const send = vi.fn()
  vi.stubGlobal('fetch', send)
  const empty = { ...usage, items: [] }
  send.mockResolvedValueOnce(Response.json(empty))
  expect(
    await api.listSpacePermissionGroupUsage(params, undefined, signal),
  ).toStrictEqual(empty)
  for (const fields of [
    { groupId: 'another' },
    { nextCursor: '' },
    { extra: true },
    { items: [{ ...project, references: [] }] },
    { items: [{ ...project, state: 'retired' }] },
    {
      items: [
        { ...project, references: [{ ...reference, permission: 'other' }] },
      ],
    },
    { items: [{ ...project, references: [{ ...reference, extra: true }] }] },
  ]) {
    send.mockResolvedValueOnce(Response.json({ ...usage, ...fields }))
    await expect(
      api.listSpacePermissionGroupUsage(params, undefined, signal),
    ).rejects.toThrow()
  }
})

it('distinguishes stale group and grant revisions from the last administrator refusal', async () => {
  const refuse = (code: string) =>
    vi.stubGlobal('fetch', () =>
      Promise.resolve(Response.json({ code, message: '' }, { status: 409 })),
    )
  refuse('stale_permission_group_revision')
  await expect(api.updateSpaceUserGroup(params, update)).rejects.toMatchObject({
    recovery: 'diff',
  })
  refuse('stale_space_department_grant_revision')
  await expect(
    api.replaceSpaceDepartmentGrants(spaceId, grants),
  ).rejects.toMatchObject({ recovery: 'diff' })
  refuse('last_space_admin')
  await expect(
    api.replaceSpaceDepartmentGrants(spaceId, grants),
  ).rejects.toMatchObject({
    code: 'last_space_admin',
    recovery: null,
  })
})
