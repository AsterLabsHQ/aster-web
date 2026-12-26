import type { IconName } from '@aster/ui/icons'
import type { Definition, Role } from '../api'
import { keyOf } from '../new-key'
import { typesWith } from './edit'

export const roleIcon: IconName = 'User'

// What a person enters about a role.
export type RoleValues = {
  readonly name: string
  readonly multiple: boolean
  readonly typeIds: readonly string[]
}

export function valuesOf(
  definition: Definition,
  role: Role | undefined,
): RoleValues {
  return role
    ? {
        name: role.name,
        multiple: role.multiple === true,
        typeIds: typesWith(definition, role.id).map(({ id }) => id),
      }
    : { name: '', multiple: false, typeIds: [] }
}

// The role as it goes into the configuration. What this form does not know stays.
export function roleOf(
  { name, multiple }: RoleValues,
  before: Role | undefined,
  newId: () => string,
): Role {
  const id = before?.id ?? newId()
  const { multiple: _multiple, ...rest } = before ?? {
    id,
    key: keyOf('role', id),
  }
  // The server leaves out what does not hold. So does this, and nothing looks changed.
  return { ...rest, name: name.trim(), ...(multiple && { multiple }) }
}
