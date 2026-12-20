export const overscan = 6

export type Cell = { row: number; column: number }
export type Bounds = { startIndex: number; endIndex: number }

export function windowRange(range: Bounds, count: number, extra = overscan) {
  return {
    start: Math.max(0, range.startIndex - extra),
    end: Math.min(count, range.endIndex + extra + 1),
  }
}

// The retained focus anchor isn't part of the caller's data request.
export function mountedIndices(
  range: Bounds & { count: number; overscan: number },
  active: number,
) {
  const { start, end } = windowRange(range, range.count, range.overscan)
  const indices = Array.from({ length: end - start }, (_, n) => start + n)
  if (active >= 0 && active < start) indices.unshift(active)
  if (active >= end && active < range.count) indices.push(active)
  return indices
}

export function ariaIndices({ row, column }: Cell) {
  return { rowIndex: row + 2, colIndex: column + 1 }
}

type Action =
  Cell | 'toggle' | 'select' | 'expand' | 'activate' | 'resize' | 'edit'
type Key = { key: string; ctrlKey?: boolean; shiftKey?: boolean }
export function navigate(
  { key, ctrlKey = false, shiftKey = false }: Key,
  { row, column }: Cell,
  rows: number,
  columns: number,
  page: number,
  expansion?: boolean,
): Action | undefined {
  const last = rows - 1
  const first = Math.min(0, last)
  switch (key) {
    case 'ArrowUp':
      return { row: Math.max(-1, row - 1), column }
    case 'ArrowDown':
      return { row: Math.min(last, row + 1), column }
    case 'ArrowLeft':
      return expansion === true
        ? 'expand'
        : { row, column: Math.max(0, column - 1) }
    case 'ArrowRight':
      return expansion === false
        ? 'expand'
        : { row, column: Math.min(columns - 1, column + 1) }
    case 'Home':
      return { row: ctrlKey ? -1 : row, column: 0 }
    case 'End':
      return { row: ctrlKey ? last : row, column: columns - 1 }
    case 'PageUp':
      return { row: Math.max(first, row - page), column }
    case 'PageDown':
      return { row: Math.min(last, row + page), column }
    case ' ':
      return shiftKey ? 'select' : 'toggle'
    case 'Enter':
      return 'activate'
    case 'F2':
      return row < 0 ? 'resize' : 'edit'
  }
}

// A location can change without a new request to follow the item.
export function createOpenedTracker() {
  let followed: string | undefined
  return (id: string | undefined, blocked: boolean) => {
    if (id === followed) return false
    followed = blocked ? undefined : id
    return followed !== undefined
  }
}
