import type { Definition, FieldBinding, ItemType, VisibilityRule } from '../api'
import { groupSelection, savedGroups, type GroupSelection } from '../groups'

// Who sees one field, and who changes it. Nobody named: whoever may do so with the item.
export type Limit = {
  // That of the field.
  readonly id: string
  readonly read: readonly string[]
  readonly write: readonly string[]
  readonly readGroups: GroupSelection
  readonly writeGroups: GroupSelection
}

type RuleGroups = {
  readonly id: string
  readonly groups: GroupSelection
}

export type AccessValues = {
  // Only whoever takes part in an item sees it.
  readonly participants: boolean
  readonly groups: GroupSelection
  readonly rules: readonly RuleGroups[]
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
    readGroups: groupSelection(readGroupIds),
    writeGroups: groupSelection(writeGroupIds),
  }
}

const isOpen = ({ read, write, readGroups, writeGroups }: Limit) =>
  read.length +
    write.length +
    readGroups.ids.length +
    writeGroups.ids.length ===
  0

export const valuesOf = ({
  visibility,
  readGroupIds,
  visibilityRules = [],
  fieldBindings,
}: ItemType): AccessValues => ({
  participants: visibility === 'participants',
  groups: groupSelection(readGroupIds),
  rules: visibilityRules.map(({ id, groupIds }) => ({
    id,
    groups: groupSelection(groupIds),
  })),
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

export function ruleChoices({ rules }: AccessValues, type: ItemType) {
  return (type.visibilityRules ?? []).flatMap((rule) => {
    const selected = rules.find(({ id }) => id === rule.id)
    if (!selected) return []
    // A rule with no other requirements needs at least one group.
    const missing =
      rule.participants !== true &&
      (rule.relatedParticipants ?? []).length === 0 &&
      (rule.managersOf ?? []).length === 0 &&
      selected.groups.ids.length === 0
    return [{ ...selected, name: rule.name, missing }]
  })
}

function withRuleGroups(
  rule: VisibilityRule,
  rules: readonly RuleGroups[],
): VisibilityRule {
  const selected = rules.find(({ id }) => id === rule.id)
  if (!selected) return rule
  const { groupIds: current, ...rest } = rule
  const groupIds = savedGroups(selected.groups, current)
  return { ...rest, ...(groupIds.length > 0 && { groupIds }) }
}

function bindingWith(
  binding: FieldBinding,
  limit: Limit | undefined,
): FieldBinding {
  const {
    readRoleIds: _readRoles,
    writeRoleIds: _writeRoles,
    readGroupIds: previousReadGroups,
    writeGroupIds: previousWriteGroups,
    ...rest
  } = binding
  if (!limit) return rest
  const readGroupIds = savedGroups(limit.readGroups, previousReadGroups)
  const writeGroupIds = savedGroups(limit.writeGroups, previousWriteGroups)
  return {
    ...rest,
    ...(limit.read.length > 0 && { readRoleIds: limit.read }),
    ...(limit.write.length > 0 && { writeRoleIds: limit.write }),
    ...(readGroupIds.length > 0 && { readGroupIds }),
    ...(writeGroupIds.length > 0 && { writeGroupIds }),
  }
}

function withAccess(
  {
    visibility,
    readGroupIds: previousGroups,
    visibilityRules,
    ...type
  }: ItemType,
  { participants, limits, removed, groups, rules }: AccessValues,
): ItemType {
  // The server may name what holds without a word. Then so does this, and nothing looks
  // changed.
  const next = participants ? 'participants' : visibility && 'project'
  const readGroupIds = savedGroups(groups, previousGroups)
  return {
    ...type,
    ...(next && { visibility: next }),
    ...(readGroupIds.length > 0 && { readGroupIds }),
    ...(visibilityRules && {
      visibilityRules: visibilityRules.map((rule) =>
        withRuleGroups(rule, rules),
      ),
    }),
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
