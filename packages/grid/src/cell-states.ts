import { isCellEditable } from './edit-access'
import type { GridEditSnapshot } from './edit-session'
import type { GridView } from './use-grid'
import { isCommitPending } from './write'

// What the cells of one item say about changes: may change, on the way, or refused.
export function cellStates<Row>(
  {
    firstScrolling,
    horizontal,
    pinned,
    scrolling,
  }: Pick<
    GridView<Row>,
    'firstScrolling' | 'horizontal' | 'pinned' | 'scrolling'
  >,
  snapshot: GridEditSnapshot<Row>,
  rowId: string,
  row: number,
) {
  const states = new Map<
    string,
    { editable: boolean; pending: boolean; error: string | undefined }
  >()
  function add(track: GridView<Row>['tracks'][number], column: number) {
    const id = track.definition.id
    const status = snapshot.cellStatus?.(rowId, id)
    states.set(id, {
      editable: isCellEditable(snapshot, row, column),
      pending: isCommitPending(status),
      error: typeof status === 'object' ? status.error : undefined,
    })
  }
  pinned.forEach((track, index) => {
    add(track, index + 1)
  })
  for (const item of horizontal.view.items) {
    const track = scrolling.at(item.index)
    if (track) add(track, firstScrolling + item.index)
  }
  return states
}
