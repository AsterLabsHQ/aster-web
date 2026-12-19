import type { GridCellCommit, GridCommit } from './types'

function swap<Kind extends GridCellCommit['kind'], Value>(cell: {
  readonly kind: Kind
  readonly rowId: string
  readonly columnId: string
  readonly value: Value
  readonly previous: Value
}) {
  return { ...cell, previous: cell.value, value: cell.previous }
}

function invert(cell: GridCellCommit): GridCellCommit {
  switch (cell.kind) {
    case 'text':
      return swap(cell)
    case 'options-single':
      return swap(cell)
    case 'options-multiple':
      return swap(cell)
    case 'person-single':
      return swap(cell)
    case 'person-multiple':
      return swap(cell)
    case 'dateRange':
      return swap(cell)
  }
}

export function invertCells([
  first,
  ...rest
]: GridCommit['cells']): GridCommit['cells'] {
  return [invert(first), ...rest.map(invert)]
}

export function createHistory<Entry>() {
  const entries: Entry[] = []
  let cursor = 0
  return {
    record(entry: Entry) {
      entries.splice(cursor, entries.length - cursor, entry)
      if (entries.length > 100) entries.shift()
      cursor = entries.length
    },
    undo() {
      if (cursor === 0) return undefined
      cursor -= 1
      return entries.at(cursor)
    },
    redo() {
      if (cursor === entries.length) return undefined
      const entry = entries.at(cursor)
      cursor += 1
      return entry
    },
  }
}

type HistoryKey = {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}

export function historyKey(event: HistoryKey): 'undo' | 'redo' | undefined {
  if (event.altKey || !(event.ctrlKey || event.metaKey)) return
  const key = event.key.toLowerCase()
  if (key === 'z') return event.shiftKey ? 'redo' : 'undo'
  if (key === 'y' && !event.shiftKey) return 'redo'
}
