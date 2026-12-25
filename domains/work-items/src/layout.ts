import type { WorkItemField } from './types'

// How a project arranges the fields on the page of an item. Every group belongs to a tab.
export type ItemLayout = readonly {
  readonly id: string
  readonly name: string
  readonly groups: readonly {
    readonly id: string
    readonly name: string
    readonly fields: readonly string[]
  }[]
}[]

export type FieldGroup = {
  readonly id: string
  readonly name: string
  readonly fields: readonly WorkItemField[]
}
export type FieldTab = {
  readonly id: string
  readonly name: string
  readonly groups: readonly FieldGroup[]
}

// The fields as the layout wants them. Some may be hidden from this person, or have a kind
// that the page cannot show, so whatever is empty then goes.
export function arrange(
  fields: readonly WorkItemField[],
  layout: ItemLayout = [],
): {
  // These have no place in the layout, such as the roles.
  readonly rest: readonly WorkItemField[]
  readonly tabs: readonly FieldTab[]
} {
  const left = new Map(fields.map((field) => [field.id, field]))
  function take(id: string) {
    const field = left.get(id)
    left.delete(id)
    return field ? [field] : []
  }
  const tabs = layout
    .map(({ id, name, groups }) => ({
      id,
      name,
      groups: groups
        .map((group) => ({ ...group, fields: group.fields.flatMap(take) }))
        .filter((group) => group.fields.length > 0),
    }))
    .filter(({ groups }) => groups.length > 0)
  return { rest: [...left.values()], tabs }
}
