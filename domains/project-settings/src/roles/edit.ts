import type { Definition, Form, ItemType, Role } from '../api'

export function typesWith({ types }: Definition, roleId: string) {
  return types.filter(({ roleIds }) => roleIds.includes(roleId))
}

function bind(type: ItemType, roleId: string, used: boolean): ItemType {
  if (type.roleIds.includes(roleId) === used) return type
  return {
    ...type,
    roleIds: used
      ? [...type.roleIds, roleId]
      : type.roleIds.filter((id) => id !== roleId),
  }
}

// Nobody can ask for a role that the type does not have.
function ask(form: Form, roleId: string): Form {
  const { requiredRoleIds, ...rest } = form
  if (requiredRoleIds?.includes(roleId) !== true) return form
  const others = requiredRoleIds.filter((id) => id !== roleId)
  return { ...rest, ...(others.length > 0 && { requiredRoleIds: others }) }
}

// Rights that name the role stay as they are, such as who may read a field. Without the role
// they would hold for everybody, so the server asks the person to change them first.
function giveTo(
  { types, forms, ...rest }: Definition,
  roleId: string,
  typeIds: ReadonlySet<string>,
): Definition {
  return {
    ...rest,
    types: types.map((type) => bind(type, roleId, typeIds.has(type.id))),
    forms: forms.map((form) =>
      typeIds.has(form.typeId) ? form : ask(form, roleId),
    ),
  }
}

// Adds the role or takes the place of the one with its id, for exactly these types.
export function putRole(
  definition: Definition,
  role: Role,
  typeIds: readonly string[],
): Definition {
  const { roles } = definition
  return giveTo(
    {
      ...definition,
      roles: roles.some(({ id }) => id === role.id)
        ? roles.map((one) => (one.id === role.id ? role : one))
        : [...roles, role],
    },
    role.id,
    new Set(typeIds),
  )
}

export function dropRole(definition: Definition, roleId: string): Definition {
  const rest = giveTo(definition, roleId, new Set())
  return { ...rest, roles: rest.roles.filter(({ id }) => id !== roleId) }
}
