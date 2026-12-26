export type GridSelection =
  | { readonly mode: 'some'; readonly ids: ReadonlySet<string> }
  | { readonly mode: 'all'; readonly except: ReadonlySet<string> }

export function clearSelection(): GridSelection {
  return { mode: 'some', ids: new Set() }
}

export function selectAll(): GridSelection {
  return { mode: 'all', except: new Set() }
}

export function isSelected(selection: GridSelection, rowId: string): boolean {
  return selection.mode === 'some'
    ? selection.ids.has(rowId)
    : !selection.except.has(rowId)
}

export function selectedCount(
  selection: GridSelection,
  itemCount: number,
): number {
  return selection.mode === 'some'
    ? selection.ids.size
    : itemCount - selection.except.size
}

export function setRows(
  selection: GridSelection,
  ids: readonly string[],
  checked: boolean,
  itemCount: number,
): GridSelection {
  const explicit = selection.mode === 'some'
  const next = new Set(explicit ? selection.ids : selection.except)
  for (const id of ids) {
    if (checked === explicit) next.add(id)
    else next.delete(id)
  }
  if (explicit) return { mode: 'some', ids: next }
  return next.size === itemCount
    ? clearSelection()
    : { mode: 'all', except: next }
}

export function setRow(
  selection: GridSelection,
  rowId: string,
  checked: boolean,
  itemCount: number,
): GridSelection {
  return setRows(selection, [rowId], checked, itemCount)
}

export function headerState(
  selection: GridSelection,
  itemCount: number,
  loadedIds: () => Iterable<string>,
): boolean | 'mixed' {
  if (selectedCount(selection, itemCount) === 0) return false
  if (selection.mode === 'all') return selection.except.size === 0 || 'mixed'
  if (itemCount === 0 || selection.ids.size < itemCount) return 'mixed'
  const distinct = new Set<string>()
  for (const id of loadedIds()) {
    if (!selection.ids.has(id)) return 'mixed'
    distinct.add(id)
  }
  return distinct.size === itemCount || 'mixed'
}

type RowAt = (
  index: number,
) => { kind: 'item' | 'group'; id: string } | undefined
export type ClickedRow = { index: number; id: string }

// A group contributes no id. An unloaded row requires the full interval.
type SelectionId = (index: number) => string | null | undefined

function itemIds(getId: SelectionId, start: number, end: number) {
  const ids: string[] = []
  for (let index = start; index < end; index++) {
    const id = getId(index)
    if (id === undefined) return
    if (id !== null) ids.push(id)
  }
  return ids
}

export function selectionInterval(
  from: number,
  to: number,
  getId: SelectionId,
) {
  const start = Math.min(from, to)
  const end = Math.max(from, to) + 1
  return { start, end, ids: itemIds(getId, start, end) }
}

export function rowInterval(getRow: RowAt, from: number, to: number) {
  return selectionInterval(from, to, (index) => {
    const row = getRow(index)
    return row?.kind === 'group' ? null : row?.id
  })
}

export function checkboxInterval(
  getRow: RowAt,
  anchor: ClickedRow | undefined,
  target: ClickedRow,
) {
  if (!anchor) return
  const row = getRow(anchor.index)
  if (row?.kind !== 'item' || row.id !== anchor.id) return
  return rowInterval(getRow, anchor.index, target.index)
}
