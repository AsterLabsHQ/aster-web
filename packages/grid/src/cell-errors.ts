import type { GridCellStatus } from './types'

export type TrackedCellError<Row> = {
  readonly row: Row
  readonly rowId: string
  readonly columnId: string
  readonly header: string
  readonly error: string
}

export function cellKey(rowId: string, columnId: string): string {
  return rowId + '\0' + columnId
}

export function diffCommitErrors<Row>(
  previous: ReadonlyMap<string, string>,
  candidates: readonly {
    readonly row: Row
    readonly rowId: string
    readonly columnId: string
    readonly header: string
    readonly status: GridCellStatus
  }[],
): {
  readonly next: Map<string, string>
  readonly fresh: readonly TrackedCellError<Row>[]
} {
  const next = new Map<string, string>()
  const fresh: TrackedCellError<Row>[] = []
  for (const item of candidates) {
    if (typeof item.status !== 'object') continue
    const key = cellKey(item.rowId, item.columnId)
    if (next.has(key)) continue
    next.set(key, item.status.error)
    if (previous.get(key) !== item.status.error) {
      fresh.push({
        row: item.row,
        rowId: item.rowId,
        columnId: item.columnId,
        header: item.header,
        error: item.status.error,
      })
    }
  }
  return { next, fresh }
}
