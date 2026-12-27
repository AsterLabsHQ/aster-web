import { HttpError } from '@aster/transport'
import { expect, it } from 'vitest'
import { groupRefusal } from '../../apps/web/src/server/groups'
import type { Directory, Source } from '../../domains/spaces/src/groups/api'
import { readUsage } from '../../domains/spaces/src/groups/data'
import {
  grantDraft,
  grantRequest,
  groupDraft,
  groupProblem,
  groupRequest,
  mergeGrants,
  mergeGroup,
} from '../../domains/spaces/src/groups/form'

const support = { id: 'support', name: 'Support' }
const design = { id: 'design', name: 'Product design' }
const research = { id: 'research', name: 'Research' }
const existing = {
  id: 'editors',
  name: 'Editors',
  revision: 8,
  active: true,
  memberIds: ['a', 'b'],
  departments: [design, research],
}

it('creates an active group without sending an active flag or a revision', () => {
  const values = {
    ...groupDraft(),
    name: '  Editors  ',
    memberIds: ['a'],
    departments: [support],
  }
  expect(groupRequest(values)).toEqual({
    kind: 'create',
    body: { name: 'Editors', memberIds: ['a'], departmentIds: ['support'] },
  })
})

it('replaces both direct lists, including explicit clears, at the revision seen', () => {
  expect(
    groupRequest({
      ...groupDraft(existing),
      active: false,
      departments: [],
      memberIds: [],
    }),
  ).toEqual({
    kind: 'update',
    id: 'editors',
    body: {
      name: 'Editors',
      revision: 8,
      active: false,
      memberIds: [],
      departmentIds: [],
    },
  })
})

it('counts characters after trimming and checks each list separately', () => {
  const empty = groupDraft()
  const valid = { ...empty, name: '  ' + '🌟'.repeat(120) + '  ' }
  expect(groupProblem({ ...empty, name: '    ' })).toBe('required')
  expect(groupProblem(valid)).toBeUndefined()
  expect(groupProblem({ ...valid, name: 'a' + valid.name })).toBe('name')
  const many = Array.from({ length: 1001 }, (_, i) => String(i))
  expect(groupProblem({ ...valid, memberIds: many })).toBe('members')
  expect(
    groupProblem({
      ...valid,
      departments: many.map((id) => ({ id, name: id })),
    }),
  ).toBe('departments')
})

it('reapplies local changes to the new revision without reversing changes by other people', () => {
  const base = groupDraft(existing)
  const edited = {
    ...base,
    name: '  Authors ',
    memberIds: ['b', 'c'],
    departments: [research, support],
  }
  const latest = groupDraft({
    ...existing,
    active: false,
    revision: 11,
    memberIds: ['a', 'd'],
    departments: [design, { ...research, name: 'Research team' }, support],
  })
  const merged = mergeGroup(base, edited, latest)
  expect(merged.name).toBe('  Authors ')
  expect(merged.departments.map((item) => item.name)).toEqual([
    'Research team',
    'Support',
  ])
  expect(groupRequest(merged)).toEqual({
    kind: 'update',
    id: 'editors',
    body: {
      name: 'Authors',
      revision: 11,
      active: false,
      memberIds: ['d', 'c'],
      departmentIds: ['research', 'support'],
    },
  })
})

it('reads grant names at the matching revision and sends two full lists together', () => {
  const directory: Directory = {
    systemGroups: [
      { id: 'member', memberIds: [] },
      { id: 'admin', memberIds: [] },
    ],
    customGroups: [],
  }
  const empty = { revision: 0, adminDepartmentIds: [], memberDepartmentIds: [] }
  expect(grantRequest(grantDraft(empty, directory))).toEqual(empty)
  const current = {
    revision: 4,
    adminDepartmentIds: [support.id],
    memberDepartmentIds: [design.id],
  }
  expect(() => grantDraft(current, directory)).toThrow('GROUP_GRANTS_CHANGED')
  expect(() =>
    grantDraft(current, { ...directory, departmentGrantRevision: 4 }),
  ).toThrow('GROUP_DEPARTMENT_MISSING')
  const base = grantDraft(current, {
    ...directory,
    departmentGrantRevision: 4,
    systemGroups: [
      { id: 'admin', memberIds: [], departments: [support] },
      { id: 'member', memberIds: [], departments: [design] },
    ],
  })
  const next = mergeGrants(
    base,
    { ...base, admin: [], member: [design, support] },
    { revision: 6, admin: [support, research], member: [research] },
  )
  expect(grantRequest(next)).toEqual({
    revision: 6,
    adminDepartmentIds: ['research'],
    memberDepartmentIds: ['research', 'support'],
  })
})

it('distinguishes revision conflicts from name collisions and the last administrator', () => {
  const conflict = (code: string) =>
    groupRefusal(new HttpError(409, code, null))
  expect(conflict('stale_permission_group_revision')).toBe('stale')
  expect(conflict('stale_space_department_grant_revision')).toBe('stale')
  expect(conflict('last_space_admin')).toBe('lastAdmin')
  expect(conflict('permission_group_name_conflict')).toBe('duplicate')
  expect(conflict('unrecognized')).toBe('failed')
  expect(
    groupRefusal(new HttpError(400, 'invalid_permission_group_members', null)),
  ).toBe('members')
  expect(
    groupRefusal(new HttpError(400, 'invalid_space_department_grants', null)),
  ).toBe('departments')
  expect(groupRefusal(new TypeError())).toBe('failed')
})

it('follows opaque usage cursors even across empty result pages and includes templates', async () => {
  const project: Source = {
    id: 'p',
    name: 'Apollo',
    kind: 'project',
    state: 'published',
    revision: 7,
    references: [
      { targetKind: 'field', targetName: 'Reports', permission: 'field_write' },
    ],
  }
  const template: Source = {
    ...project,
    id: 't',
    name: 'Library',
    kind: 'template',
    state: 'draft',
  }
  const signal = new AbortController().signal
  const cursors: (string | undefined)[] = []
  const result = await readUsage(
    {
      usage: (id, cursor, readSignal) => {
        expect(id).toBe('editors')
        expect(readSignal).toBe(signal)
        cursors.push(cursor)
        if (cursor === undefined)
          return Promise.resolve({ items: [project], nextCursor: 'a+1/' })
        if (cursor === 'a+1/')
          return Promise.resolve({ items: [], nextCursor: 'b+2/' })
        return Promise.resolve({ items: [template] })
      },
    },
    'editors',
    signal,
  )
  expect(cursors).toEqual([undefined, 'a+1/', 'b+2/'])
  expect(result).toEqual([project, template])
})
