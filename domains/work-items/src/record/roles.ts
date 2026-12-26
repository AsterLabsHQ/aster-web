import type { WorkItemField, WorkItemValue } from '../types'
import { idsOf, idsValue, type FieldValues } from '../values'
import type { RecordRole, RoleAssignments } from './api'

// No ID of the server has a slash, so this never meets a field of the type.
const prefix = 'role/'
const roleId = (role: Pick<RecordRole, 'id'>) => prefix + role.id

// A role is a field that holds people.
export function roleField(
  role: RecordRole,
  { readOnly, required = false }: { readOnly: boolean; required?: boolean },
): WorkItemField {
  return {
    id: roleId(role),
    name: role.name,
    type: { kind: 'person', multiple: role.multiple === true },
    readOnly,
    required,
  }
}

export function roleValues(
  roles: readonly RecordRole[],
  assignments: RoleAssignments = {},
): readonly (readonly [string, WorkItemValue])[] {
  const people = new Map(Object.entries(assignments))
  return roles.flatMap((role) => {
    const value = idsValue(people.get(role.id) ?? [])
    return value ? [[roleId(role), value] as const] : []
  })
}

// The server replaces the people of all roles at once, so those that did not change go along.
// `undefined`: none of them changed.
export function assignmentsAfter(
  roles: readonly RecordRole[],
  before: RoleAssignments = {},
  values: FieldValues,
): Record<string, string[]> | undefined {
  if (!roles.some((role) => values.has(roleId(role)))) return
  const people = new Map(Object.entries(before))
  for (const role of roles) {
    const field = roleId(role)
    if (!values.has(field)) continue
    const ids = idsOf({ values }, field)
    if (ids.length === 0) people.delete(role.id)
    else people.set(role.id, ids)
  }
  return Object.fromEntries([...people].map(([id, ids]) => [id, [...ids]]))
}
