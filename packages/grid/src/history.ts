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
  // Entries that arrive during a step. They join once its answer is known.
  let waiting: Entry[] | undefined
  function add(entry: Entry) {
    entries.splice(cursor, entries.length - cursor, entry)
    if (entries.length > 100) entries.shift()
    cursor = entries.length
  }
  return {
    record(entry: Entry) {
      if (waiting) waiting.push(entry)
      else add(entry)
    },
    // Runs one step at a time. A step that is refused stays the next one.
    async replay(
      direction: 'undo' | 'redo',
      run: (entry: Entry) => boolean | Promise<boolean>,
    ) {
      const index = direction === 'undo' ? cursor - 1 : cursor
      const entry = index < 0 ? undefined : entries.at(index)
      if (waiting || entry === undefined) return
      const late: Entry[] = []
      waiting = late
      try {
        if (await run(entry)) cursor += direction === 'undo' ? -1 : 1
      } finally {
        waiting = undefined
        late.forEach(add)
      }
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
