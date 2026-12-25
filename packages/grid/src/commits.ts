import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react'
import { cellKey, diffCommitErrors } from './cell-errors'
import type { GridCellStatus, GridCommit } from './types'
import type { GridView, SurfaceProps } from './use-grid'

type TrackedCommit<Row> = {
  readonly row: Row
  readonly rowId: string
  readonly columnId: string
  readonly header: string
}

// Hands changes to the caller, and says which ones it refused, also after the cell left the page.
export function useCommits<Row>(
  props: SurfaceProps<Row>,
  { data, tracks }: Pick<GridView<Row>, 'data' | 'tracks'>,
  announce: (message: string) => void,
) {
  const recentCommitsRef = useRef(new Map<string, TrackedCommit<Row>>())
  const announcedErrorsRef = useRef(new Map<string, string>())
  const { resultKey } = props
  const startOver = useEffectEvent(() => {
    announce('')
    recentCommitsRef.current.clear()
    announcedErrorsRef.current.clear()
  })
  useLayoutEffect(() => {
    startOver()
  }, [resultKey])
  const checkCommitErrors = useEffectEvent(() => {
    if (props.onCommit === undefined) {
      recentCommitsRef.current.clear()
      if (announcedErrorsRef.current.size > 0)
        announcedErrorsRef.current.clear()
      return
    }
    const candidates: {
      readonly row: Row
      readonly rowId: string
      readonly columnId: string
      readonly header: string
      readonly status: GridCellStatus
    }[] = []
    for (const { display } of data) {
      if (display?.kind !== 'item') continue
      for (const track of tracks) {
        const status = props.cellStatus(display.id, track.definition.id)
        if (typeof status === 'object') {
          candidates.push({
            row: display.row,
            rowId: display.id,
            columnId: track.definition.id,
            header: track.definition.header,
            status,
          })
        }
      }
    }
    for (const [key, tracked] of recentCommitsRef.current) {
      const status = props.cellStatus(tracked.rowId, tracked.columnId)
      if (status === undefined) {
        recentCommitsRef.current.delete(key)
        continue
      }
      if (typeof status === 'object') {
        candidates.push({
          row: tracked.row,
          rowId: tracked.rowId,
          columnId: tracked.columnId,
          header: tracked.header,
          status,
        })
      }
    }
    const { next, fresh } = diffCommitErrors(
      announcedErrorsRef.current,
      candidates,
    )
    announcedErrorsRef.current.clear()
    for (const [key, message] of next)
      announcedErrorsRef.current.set(key, message)
    if (fresh.length > 0) announce(fresh.map(props.formatCommitError).join(' '))
  })

  useEffect(() => {
    checkCommitErrors()
  })

  function commit(batch: GridCommit, indices: Iterable<number>) {
    if (!props.onCommit) return
    const rows = new Map<string, Row>()
    for (const index of indices) {
      const item = props.getRow(index)
      if (item?.kind === 'item') rows.set(item.id, item.row)
    }
    const headers = new Map(
      tracks.map(({ definition }) => [definition.id, definition.header]),
    )
    for (const { rowId, columnId } of batch.cells) {
      const row = rows.get(rowId),
        header = headers.get(columnId)
      if (row !== undefined && header !== undefined)
        recentCommitsRef.current.set(cellKey(rowId, columnId), {
          row,
          rowId,
          columnId,
          header,
        })
    }
    const result = props.onCommit(batch)
    if (result !== undefined) void result.catch(() => undefined)
  }
  return commit
}
