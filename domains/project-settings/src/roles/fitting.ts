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
