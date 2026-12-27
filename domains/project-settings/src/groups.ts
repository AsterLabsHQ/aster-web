import type { PermissionGroup } from './api'

export const groupLimit = 80

// Only the groups explicitly added or removed here change in a newer draft.
export function groupSelection(ids: readonly string[] = []) {
  return { initial: ids, ids }
}
export type GroupSelection = ReturnType<typeof groupSelection>

export function savedGroups(
  { initial, ids }: GroupSelection,
  current: readonly string[] = [],
) {
  const kept = current.filter((id) => !initial.includes(id) || ids.includes(id))
  const added = ids.filter(
    (id) => !initial.includes(id) && !current.includes(id),
  )
  return [...kept, ...added]
}

type Labels = {
  readonly removed: string
  readonly inactive: (name: string) => string
  readonly space: (name: string) => string
  readonly organization: (name: string) => string
}

export function groupChoices(
  directory: readonly PermissionGroup[],
  selected: readonly string[],
  labels: Labels,
) {
  const byId = new Map(directory.map((group) => [group.id, group]))
  const active = directory.filter(({ active }) => active)
  const names = new Set<string>()
  const duplicates = new Set<string>()
  for (const { name } of directory) {
    if (names.has(name)) duplicates.add(name)
    names.add(name)
  }
  function nameOf(group: PermissionGroup) {
    const { name, spaceId } = group
    if (!duplicates.has(name)) return name
    return spaceId === undefined
      ? labels.organization(name)
      : labels.space(name)
  }
  // A chosen group remains removable after it disappears from the options.
  const chosen = selected.map((id) => {
    const group = byId.get(id)
    if (!group) return { id, name: labels.removed }
    const name = nameOf(group)
    return { id, name: group.active ? name : labels.inactive(name) }
  })
  const available = active
    .filter(({ id }) => !selected.includes(id))
    .map((group) => ({
      id: group.id,
      name: nameOf(group),
      disabled: selected.length >= groupLimit,
    }))
  return [...chosen, ...available]
}
