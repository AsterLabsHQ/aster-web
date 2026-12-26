import type { Definition, FieldBinding, ItemType, Role } from '../api'

// Who sees one field, and who changes it. Nobody named: whoever may do so with the item.
export type Limit = {
  // That of the field.
  readonly id: string
  readonly read: readonly string[]
  readonly write: readonly string[]
  // The server also knows groups of the organization. They stay as they are.
  readonly readGroups: boolean
  readonly writeGroups: boolean
}

export type AccessValues = {
  // Only whoever takes part in an item sees it.
  readonly participants: boolean
  readonly limits: readonly Limit[]
  // Fields that the person took off the list. Those that somebody else put there stay.
  readonly removed: readonly string[]
}

function limitOf({
  fieldId,
  readRoleIds = [],
  readGroupIds = [],
  writeRoleIds = [],
  writeGroupIds = [],
}: FieldBinding): Limit {
  return {
    id: fieldId,
    read: readRoleIds,
    write: writeRoleIds,
    readGroups: readGroupIds.length > 0,
    writeGroups: writeGroupIds.length > 0,
  }
}

const isOpen = ({ read, write, readGroups, writeGroups }: Limit) =>
  read.length + write.length === 0 && !readGroups && !writeGroups

export const valuesOf = ({
  visibility,
  fieldBindings,
}: ItemType): AccessValues => ({
  participants: visibility === 'participants',
  limits: fieldBindings.map(limitOf).filter((limit) => !isOpen(limit)),
  removed: [],
})

// Limits exactly these fields. For whom comes next, or it is what the type says now.
export const limitFields = (
  { limits, removed, ...rest }: AccessValues,
  fieldIds: readonly string[],
  bindings: readonly FieldBinding[],
): AccessValues => ({
  ...rest,
  limits: fieldIds.map(
    (fieldId) =>
      limits.find(({ id }) => id === fieldId) ??
      limitOf(bindings.find((one) => one.fieldId === fieldId) ?? { fieldId }),
  ),
  removed: [...removed, ...limits.map(({ id }) => id)].filter(
    (id) => !fieldIds.includes(id),
  ),
})

export const withLimit = (
  { limits, ...rest }: AccessValues,
  next: Limit,
): AccessValues => ({
  ...rest,
  limits: limits.map((limit) => (limit.id === next.id ? next : limit)),
})

// Fields that stand in the list, though anybody could see and change them.
export const openLimits = ({ limits }: AccessValues) => limits.filter(isOpen)

// A role that is gone stays where it was chosen, so a save cannot open the field.
export function roleChoices(
  { read, write }: Limit,
  roles: readonly Pick<Role, 'id' | 'name'>[],
  removed: string,
) {
  const choices = (ids: readonly string[]) => [
    ...roles,
    ...ids
      .filter((id) => !roles.some((role) => role.id === id))
      .map((id) => ({ id, name: removed })),
  ]
  return { read: choices(read), write: choices(write) }
}

function bindingWith(
  binding: FieldBinding,
  limit: Limit | undefined,
): FieldBinding {
  const {
    readRoleIds: _readRoles,
    writeRoleIds: _writeRoles,
    readGroupIds,
    writeGroupIds,
    ...rest
  } = binding
  if (!limit) return rest
  return {
    ...rest,
    ...(limit.read.length > 0 && { readRoleIds: limit.read }),
    ...(limit.write.length > 0 && { writeRoleIds: limit.write }),
    ...(readGroupIds && { readGroupIds }),
    ...(writeGroupIds && { writeGroupIds }),
  }
}

function withAccess(
  { visibility, ...type }: ItemType,
  { participants, limits, removed }: AccessValues,
): ItemType {
  // The server may name what holds without a word. Then so does this, and nothing looks
  // changed.
  const next = participants ? 'participants' : visibility && 'project'
  return {
    ...type,
    ...(next && { visibility: next }),
    fieldBindings: type.fieldBindings.map((binding) => {
      const limit = limits.find(({ id }) => id === binding.fieldId)
      return limit || removed.includes(binding.fieldId)
        ? bindingWith(binding, limit)
        : binding
    }),
  }
}

// Fields that the type lost or got since the person opened the form stay as they are now.
export const putAccess = (
  definition: Definition,
  typeId: string,
  values: AccessValues,
): Definition => ({
  ...definition,
  types: definition.types.map((type) =>
    type.id === typeId ? withAccess(type, values) : type,
  ),
})
