import { isSelected, selectedCount, type GridSelection } from '@aster/grid'
import { itemCount, listOf, sameList } from './lists'
import type { BoardProps, BoardList } from './types'

type Location = BoardList & { index: number }

// Selection belongs to the item. A move also needs the occurrence that was selected.
export function selectedOrigins() {
  const sources = new Map<string, BoardList>()
  function rememberSelection(next: GridSelection, anchor?: BoardList) {
    if (next.mode === 'all' || !anchor) {
      sources.clear()
      return
    }
    for (const id of sources.keys()) if (!next.ids.has(id)) sources.delete(id)
    for (const id of next.ids)
      if (!sources.has(id)) sources.set(id, listOf(anchor))
  }
  function selectionFor(board: BoardProps, id: string, columnId?: string) {
    const { selection, moving } = board
    const selected = isSelected(selection, id)
    const count = selected ? selectedCount(selection, itemCount(board)) : 1
    const limit = moving?.selectionLimit
    const denied = limit && count > limit.count ? limit.reason : undefined
    const members =
      selected && selection.mode === 'some' && denied === undefined
        ? selection.ids
        : new Set([id])
    const from = new Map<string, BoardList>()
    const source =
      board.lanes || columnId === undefined ? undefined : { columnId }
    let missing = false
    for (const member of members) {
      const preferred = member === id ? source : sources.get(member)
      const at = board.locateCard(member, preferred)
      const origin = preferred ?? at
      if (origin) from.set(member, listOf(origin))
      if (!at || (preferred && !sameList(at, preferred))) missing = true
    }
    const incomplete =
      selected && denied === undefined && (selection.mode === 'all' || missing)
    return { from, members, denied, count, ids: incomplete ? [] : [...members] }
  }
  return { selectionFor, rememberSelection }
}

// The order of a block is the displayed order, independent of the order of clicks.
export function orderedOrigins(
  board: BoardProps,
  ids: readonly string[],
  preferred: ReadonlyMap<string, BoardList>,
) {
  const positions = new Map<string, Location>()
  const from = new Map<string, BoardList>()
  for (const id of ids) {
    const at = board.locateCard(id, preferred.get(id))
    if (!at) continue
    positions.set(id, at)
    from.set(id, listOf(at))
  }
  if (ids.length < 2 || board.lanes) return { from, ids }
  const columns = new Map(board.columns.map(({ id }, index) => [id, index]))
  return {
    from,
    ids: ids.toSorted((a, b) => {
      const first = positions.get(a)
      const other = positions.get(b)
      if (!first || !other) return 0
      return first.columnId === other.columnId
        ? first.index - other.index
        : (columns.get(first.columnId) ?? 0) -
            (columns.get(other.columnId) ?? 0)
    }),
  }
}
