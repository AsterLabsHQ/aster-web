import type { Definition, ItemType, Role } from '../api'

// An item has a role only when its type has it. These are the roles that every item of the
// types has, and those that somebody chose before.
export const fittingRoles = (
  { roles }: Definition,
  types: readonly ItemType[],
  chosen: readonly string[],
): readonly Role[] =>
  roles.filter(
    ({ id }) =>
      chosen.includes(id) || types.every(({ roleIds }) => roleIds.includes(id)),
  )

// What people choose from. A role that is gone stays where somebody chose it, so a save
// never changes unseen who is meant.
export const roleChoices = (
  roles: readonly Pick<Role, 'id' | 'name'>[],
  chosen: readonly string[],
  removed: string,
): readonly Pick<Role, 'id' | 'name'>[] => [
  ...roles,
  ...chosen
    .filter((id) => !roles.some((role) => role.id === id))
    .map((id) => ({ id, name: removed })),
]
