import type { EntryIconKey } from '@aster/ui'
import type { Definition, Entry, ItemType } from '../api'
import { savedGroups, type GroupSelection } from '../groups'

export type Entries = readonly Entry[]

export function entryOf(
  values: {
    readonly name: string
    readonly typeId: string
    readonly icon: EntryIconKey
    readonly hidden: boolean
    readonly groups: GroupSelection
  },
  before: Entry | undefined,
  newId: () => string,
): Entry {
  const {
    defaultViewId,
    visibleGroupIds: previous,
    ...rest
  }: Partial<Entry> = before ?? {}
  const visibleGroupIds = savedGroups(values.groups, previous)
  return {
    ...rest,
    id: before?.id ?? newId(),
    name: values.name.trim(),
    typeId: values.typeId,
    icon: values.icon,
    hidden: values.hidden,
    ...(visibleGroupIds.length > 0 && { visibleGroupIds }),
    // The view belongs to the type.
    ...(before?.typeId === values.typeId &&
      defaultViewId !== undefined && {
        defaultViewId,
      }),
  }
}

// Adds the entry at the end, or takes the place of the one with its id.
export function putEntry(entries: Entries, entry: Entry): Entries {
  return entries.some(({ id }) => id === entry.id)
    ? entries.map((one) => (one.id === entry.id ? entry : one))
    : [...entries, entry]
}

export const dropEntry = (entries: Entries, entryId: string): Entries =>
  entries.filter(({ id }) => id !== entryId)

// Puts the entries into this order. What somebody else added meanwhile comes last.
export function orderEntries(
  entries: Entries,
  ids: readonly string[],
): Entries {
  const placeOf = ({ id }: Entry) => {
    const place = ids.indexOf(id)
    return place < 0 ? ids.length : place
  }
  return entries.toSorted((a, b) => placeOf(a) - placeOf(b))
}

// The types that people can make items of, though no entry leads to them.
export function typesWithoutEntry(
  { types }: Definition,
  entries: Entries,
): readonly ItemType[] {
  return types.filter(
    ({ id, disabled }) =>
      disabled !== true && !entries.some(({ typeId }) => typeId === id),
  )
}
