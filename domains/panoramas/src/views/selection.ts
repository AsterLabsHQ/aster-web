import type { GridSelection } from '@aster/grid'

// The most items that one change of the members of a view may name.
export const removalLimit = 500

// Only what has been loaded can be chosen, in the order of the table.
export function chosenRows(ids: readonly string[], selection: GridSelection) {
  return ids.filter((id) =>
    selection.mode === 'all'
      ? !selection.except.has(id)
      : selection.ids.has(id),
  )
}
