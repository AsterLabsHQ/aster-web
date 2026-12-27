import type { CustomGroup, Department, Directory, Grants } from './api'

export type GroupDraft = {
  readonly source?: Pick<CustomGroup, 'id' | 'revision'>
  readonly name: string
  readonly active: boolean
  readonly memberIds: readonly string[]
  readonly departments: readonly Department[]
}
export type GrantDraft = {
  readonly revision: number
  readonly admin: readonly Department[]
  readonly member: readonly Department[]
}

export function groupDraft(group?: CustomGroup): GroupDraft {
  if (!group) return { name: '', active: true, memberIds: [], departments: [] }
  const { id, revision, name, active, memberIds, departments = [] } = group
  return { source: { id, revision }, name, active, memberIds, departments }
}

const departmentId = ({ id }: Department) => id

export function groupProblem({ name, memberIds, departments }: GroupDraft) {
  const trimmed = name.trim()
  if (!trimmed) return 'required'
  if (Array.from(trimmed).length > 120) return 'name'
  if (memberIds.length > 1000) return 'members'
  if (departments.length > 1000) return 'departments'
  return undefined
}

export function groupRequest({
  source,
  name,
  memberIds,
  departments,
  active,
}: GroupDraft) {
  const body = {
    name: name.trim(),
    memberIds: [...memberIds],
    departmentIds: departments.map(departmentId),
  }
  return source
    ? {
        kind: 'update' as const,
        id: source.id,
        body: { ...body, revision: source.revision, active },
      }
    : { kind: 'create' as const, body }
}

// The grant operation returns IDs. Only a directory at the same revision can name them.
export function grantDraft(grants: Grants, directory: Directory): GrantDraft {
  if (grants.revision !== (directory.departmentGrantRevision ?? 0))
    throw new Error('GROUP_GRANTS_CHANGED')
  const names = new Map(
    directory.systemGroups.flatMap(({ departments = [] }) =>
      departments.map((value) => [value.id, value] as const),
    ),
  )
  function named(id: string) {
    const found = names.get(id)
    if (!found) throw new Error('GROUP_DEPARTMENT_MISSING')
    return found
  }
  return {
    revision: grants.revision,
    admin: grants.adminDepartmentIds.map(named),
    member: grants.memberDepartmentIds.map(named),
  }
}

export function grantRequest({ revision, admin, member }: GrantDraft): Grants {
  return {
    revision,
    adminDepartmentIds: admin.map(departmentId),
    memberDepartmentIds: member.map(departmentId),
  }
}

// Replay only explicit additions and removals. A concurrent addition stays, and a
// person or department that someone else removed is not silently added back.
function mergeList<Value>(
  before: readonly Value[],
  edited: readonly Value[],
  latest: readonly Value[],
  key: (item: Value) => string,
) {
  const previous = new Set(before.map(key))
  const chosen = new Set(edited.map(key))
  const current = new Set(latest.map(key))
  return [
    ...latest.filter(
      (item) => !previous.has(key(item)) || chosen.has(key(item)),
    ),
    ...edited.filter(
      (item) => !previous.has(key(item)) && !current.has(key(item)),
    ),
  ]
}

export function mergeGroup(
  before: GroupDraft,
  edited: GroupDraft,
  latest: GroupDraft,
): GroupDraft {
  return {
    ...latest,
    name: edited.name === before.name ? latest.name : edited.name,
    active: edited.active === before.active ? latest.active : edited.active,
    memberIds: mergeList(
      before.memberIds,
      edited.memberIds,
      latest.memberIds,
      (id) => id,
    ),
    departments: mergeList(
      before.departments,
      edited.departments,
      latest.departments,
      departmentId,
    ),
  }
}

export function mergeGrants(
  before: GrantDraft,
  edited: GrantDraft,
  latest: GrantDraft,
): GrantDraft {
  return {
    revision: latest.revision,
    admin: mergeList(before.admin, edited.admin, latest.admin, departmentId),
    member: mergeList(
      before.member,
      edited.member,
      latest.member,
      departmentId,
    ),
  }
}
