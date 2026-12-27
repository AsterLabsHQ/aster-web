import type { GridSelection } from '@aster/grid'
import type { RecordRow } from '../record/api'
import { windowSize, type RecordWindows } from './use-windows'

export function selectionSize(selection: GridSelection, total: number) {
  return selection.mode === 'some'
    ? selection.ids.size
    : total - selection.except.size
}

// One item can have more than one position. A batch still names it only once.
export async function selectedRows(
  list: Pick<RecordWindows, 'visible' | 'get' | 'total' | 'range' | 'rowAt'> & {
    readonly sections:
      readonly { readonly id: string; readonly total: number }[] | undefined
  },
  selection: GridSelection,
  current?: () => boolean,
  ordered = false,
  refreshed = false,
) {
  const count = selectionSize(selection, list.total)
  if (selection.mode === 'some' && count <= windowSize) {
    const ids = Array.from(selection.ids)
    const rows = ids.flatMap(
      (id) => (refreshed ? undefined : list.visible(id)) ?? list.get(id) ?? [],
    )
    if (rows.length === ids.length) {
      if (!ordered) return rows
      const positions = new Map(ids.map((id) => [id, list.rowAt(id)]))
      if (ids.every((id) => positions.get(id) !== undefined))
        return rows.toSorted(
          (a, b) => (positions.get(a.id) ?? 0) - (positions.get(b.id) ?? 0),
        )
    }
  }
  const picked = new Map<string, RecordRow>()
  const sections = list.sections ?? [{ id: undefined, total: list.total }]
  for (const section of sections) {
    for (let start = 0; start < section.total; start += windowSize) {
      if (current && !current()) return []
      const rows = await list.range(
        start,
        Math.min(section.total, start + windowSize),
        section.id,
      )
      for (const row of rows)
        if (
          selection.mode === 'some'
            ? selection.ids.has(row.id)
            : !selection.except.has(row.id)
        )
          picked.set(row.id, row)
      if (selection.mode === 'some' && picked.size === count)
        return Array.from(picked.values())
    }
  }
  if (picked.size !== count) throw Error('RECORDS_SELECTION_CHANGED')
  return Array.from(picked.values())
}
