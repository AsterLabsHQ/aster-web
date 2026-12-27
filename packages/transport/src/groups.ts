import * as z from 'zod/mini'
import { distinct } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  positiveRevision,
  read,
  send,
  spaceRole,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import { groupName, groupSummary } from './project-groups'

export { connectProjectGroups } from './project-groups'

const departmentId = z.guid().check(z.lowercase())
const departmentIds = z
  .array(departmentId)
  .check(z.maxLength(1000), z.refine(distinct))
const memberIds = z.array(id).check(z.maxLength(1000), z.refine(distinct))
const department: z.ZodMiniType<Schemas['PermissionGroupDepartment']> =
  z.object({
    id: departmentId,
    name: groupName,
  })
const departmentOption: z.ZodMiniType<Schemas['OrganizationDepartmentOption']> =
  z.strictObject({
    id: departmentId,
    key: id,
    name: groupName,
    parentKey: z.exactOptional(id),
  })
const options = z.object({
  items: z.array(departmentOption).check(z.maxLength(50)),
})
const bindings = {
  departmentIds: z.exactOptional(departmentIds),
  departments: z.exactOptional(z.array(department).check(z.maxLength(1000))),
}

// An unnamed binding would disappear the next time the form saved the list.
function namedDepartments({
  departmentIds: ids = [],
  departments = [],
}: Pick<Schemas['TenantPermissionGroup'], 'departmentIds' | 'departments'>) {
  const named = new Set(departments.map((entry) => entry.id))
  return (
    named.size === departments.length &&
    named.size === ids.length &&
    ids.every((key) => named.has(key))
  )
}

const systemGroup = z
  .object({
    id: spaceRole,
    name: z.string(),
    memberIds: z.array(id).check(z.refine(distinct)),
    ...bindings,
  })
  .check(z.refine(namedDepartments))
const grantRevision = z.int().check(z.nonnegative())
const directory = z.object({
  systemGroups: z.array(systemGroup).check(
    z.length(2),
    z.refine((rows) => distinct(rows.map((row) => row.id))),
  ),
  customGroups: z.array(
    z.object({
      ...groupSummary.shape,
      memberCount: z.int().check(z.nonnegative()),
    }),
  ),
  departmentGrantRevision: z.exactOptional(grantRevision),
}) satisfies z.ZodMiniType<Schemas['SpaceUserGroupDirectory']>
const grants: z.ZodMiniType<Schemas['SpaceDepartmentGrants']> = z.strictObject({
  revision: grantRevision,
  adminDepartmentIds: departmentIds,
  memberDepartmentIds: departmentIds,
})
const group: z.ZodMiniType<Schemas['TenantPermissionGroup']> = z
  .object({
    ...groupSummary.shape,
    memberIds,
    ...bindings,
  })
  .check(z.refine(namedDepartments))
const createGroup: z.ZodMiniType<Body<'createSpaceUserGroup'>> = z.strictObject(
  {
    name: groupName,
    memberIds: z.exactOptional(memberIds),
    departmentIds: z.exactOptional(departmentIds),
  },
)
const updateGroup: z.ZodMiniType<Body<'updateSpaceUserGroup'>> = z.strictObject(
  {
    name: groupName,
    memberIds,
    active: z.boolean(),
    revision: positiveRevision,
    departmentIds: z.exactOptional(departmentIds),
  },
)

const reference: z.ZodMiniType<Schemas['PermissionGroupUsageReference']> =
  z.strictObject({
    typeId: z.exactOptional(id),
    typeName: z.exactOptional(z.string()),
    targetKind: z.enum([
      'work_item_type',
      'visibility_rule',
      'field',
      'module',
    ]),
    targetId: id,
    targetName: z.string(),
    permission: z.enum([
      'type_read',
      'conditional_row_visibility',
      'field_read',
      'field_write',
      'module_visibility',
      'create',
      'update',
      'batch_update',
      'export',
      'team_work_time',
      'team_workload',
      'transition',
      'archive',
      'restore',
      'delete',
      'recover',
    ]),
  })
const source: z.ZodMiniType<Schemas['PermissionGroupUsageSource']> =
  z.strictObject({
    id,
    kind: z.enum(['project', 'template']),
    name: z.string(),
    state: z.enum(['draft', 'published', 'current']),
    revision: positiveRevision,
    references: z.array(reference).check(z.minLength(1)),
  })
const usageCursor = z.string().check(z.minLength(1), z.maxLength(512))
const usage: z.ZodMiniType<Schemas['PermissionGroupUsagePage']> =
  z.strictObject({
    groupId: id,
    active: z.boolean(),
    items: z.array(source).check(z.maxLength(50)),
    nextCursor: z.exactOptional(usageCursor),
  })

const space = '/open/v1/spaces/{spaceId}'
const groups = space + '/user-groups'
const one = groups + '/{groupId}'
const system = space + '/system-user-group-departments'
const registry: Registry = [
  ['listSpaceUserGroups', read(groups)],
  ['getSpaceUserGroup', read(one)],
  [
    'createSpaceUserGroup',
    { ...send('POST', groups, createGroup), statuses: [201] },
  ],
  [
    'updateSpaceUserGroup',
    {
      ...send('PUT', one, updateGroup),
      preconditions: ['configurationRevision'],
      conflicts: { stale_permission_group_revision: 'diff' },
    },
  ],
  [
    'searchSpacePermissionGroupDepartments',
    { ...read(space + '/user-group-departments'), query: ['search'] },
  ],
  ['getSpaceDepartmentGrants', read(system)],
  [
    'replaceSpaceDepartmentGrants',
    {
      ...send('PUT', system, grants),
      // Like a draft, the pair of lists has revision zero before the first save.
      preconditions: ['draftRevision'],
      conflicts: { stale_space_department_grant_revision: 'diff' },
    },
  ],
  [
    'listSpacePermissionGroupUsage',
    {
      ...read(space + '/permission-groups/{groupId}/usage'),
      query: ['limit', 'cursor'],
    },
  ],
]

type Group = { spaceId: string; groupId: string }

export function connectSpaceGroups(token: Token) {
  const request = createTransport(registry, token)
  return {
    listSpaceUserGroups: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('listSpaceUserGroups', {
        params: { spaceId },
        signal,
      })
      return directory.parse(value)
    },
    getSpaceUserGroup: async (params: Group, signal: Cancellation) => {
      const { value } = await request('getSpaceUserGroup', { params, signal })
      return group
        .check(z.refine((row) => row.id === params.groupId))
        .parse(value)
    },
    createSpaceUserGroup: async (
      spaceId: string,
      body: Body<'createSpaceUserGroup'>,
    ) => {
      const { value } = await request('createSpaceUserGroup', {
        params: { spaceId },
        body,
      })
      return group.parse(value)
    },
    updateSpaceUserGroup: async (
      params: Group,
      body: Body<'updateSpaceUserGroup'>,
    ) => {
      const { value } = await request('updateSpaceUserGroup', { params, body })
      return group
        .check(z.refine((row) => row.id === params.groupId))
        .parse(value)
    },
    searchSpacePermissionGroupDepartments: async (
      spaceId: string,
      search: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('searchSpacePermissionGroupDepartments', {
        params: { spaceId },
        query: { search: groupName.parse(search) },
        signal,
      })
      return options.parse(value).items
    },
    getSpaceDepartmentGrants: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('getSpaceDepartmentGrants', {
        params: { spaceId },
        signal,
      })
      return grants.parse(value)
    },
    replaceSpaceDepartmentGrants: async (
      spaceId: string,
      body: Body<'replaceSpaceDepartmentGrants'>,
    ) => {
      const { value } = await request('replaceSpaceDepartmentGrants', {
        params: { spaceId },
        body,
      })
      return grants.parse(value)
    },
    listSpacePermissionGroupUsage: async (
      params: Group,
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listSpacePermissionGroupUsage', {
        params,
        query: {
          limit: '50',
          ...(cursor !== undefined && { cursor: usageCursor.parse(cursor) }),
        },
        signal,
      })
      return usage
        .check(z.refine((page) => page.groupId === params.groupId))
        .parse(value)
    },
  }
}
