import type { Choice } from '@aster/ui'
import type { Directory } from './api'

type Words = {
  readonly inactive: (name: string) => string
  readonly within: (parent: string, name: string) => string
  readonly missingMember: string
  readonly missingDepartment: string
  readonly missingSpace: string
}

function directoryList(
  items: readonly { option: Choice; active: boolean }[],
  missing: string,
) {
  const index = new Map(items.map(({ option }) => [option.id, option]))
  const active = items.filter((one) => one.active).map((one) => one.option)
  const available = new Set(active.map((one) => one.id))
  function selection(ids: readonly string[]) {
    return ids.map(
      (id): Choice => index.get(id) ?? { id, kind: 'option', label: missing },
    )
  }
  return {
    names: (ids: readonly string[]) => selection(ids).map((item) => item.label),
    choices: (ids: readonly string[]) => {
      const selected = selection(ids)
      // A saved entry can outlive eligibility. It stays removable, never offered as new.
      const retained = selected.filter(({ id }) => !available.has(id))
      return { items: [...active, ...retained], selected }
    },
  }
}

export function teamChoices(
  { members, departments, spaces }: Directory,
  words: Words,
) {
  const parents = new Map(
    departments.map((department) => [department.key, department]),
  )
  function departmentName(department: Directory['departments'][number]) {
    let { name, parentKey } = department
    const ancestors = new Set([department.key])
    while (
      parentKey !== undefined &&
      parentKey !== '' &&
      !ancestors.has(parentKey)
    ) {
      const parent = parents.get(parentKey)
      if (!parent) break
      ancestors.add(parent.key)
      name = words.within(parent.name, name)
      parentKey = parent.parentKey
    }
    return department.active ? name : words.inactive(name)
  }
  const lists = {
    memberIds: directoryList(
      members.map(({ id, name, kind, active }) => ({
        active,
        option: {
          id,
          kind: 'person',
          label: active ? name : words.inactive(name),
          agent: kind === 'agent',
        },
      })),
      words.missingMember,
    ),
    departmentIds: directoryList(
      departments.map((department) => ({
        active: department.active,
        option: {
          id: department.id,
          kind: 'option',
          label: departmentName(department),
        },
      })),
      words.missingDepartment,
    ),
    spaceIds: directoryList(
      spaces.map(({ id, name }) => ({
        active: true,
        option: { id, kind: 'option', label: name },
      })),
      words.missingSpace,
    ),
  }
  return {
    ...lists,
    pick: (list: List, chosen: Readonly<Record<List, readonly string[]>>) => {
      switch (list) {
        case 'memberIds':
          return lists.memberIds.choices(chosen.memberIds)
        case 'departmentIds':
          return lists.departmentIds.choices(chosen.departmentIds)
        case 'spaceIds':
          return lists.spaceIds.choices(chosen.spaceIds)
      }
    },
  }
}

type List = 'memberIds' | 'departmentIds' | 'spaceIds'

export function chosen(list: List, choices: readonly Choice[]) {
  return { [list]: choices.map(({ id }) => id) }
}

export type TeamChoices = ReturnType<typeof teamChoices>
