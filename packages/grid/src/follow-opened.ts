import { useEffectEvent, useLayoutEffect, useState } from 'react'
import type { CellCursor } from './cell-cursor'
import { createOpenedTracker } from './navigation'
import type { GridView, SurfaceProps } from './use-grid'

// Goes to the row of an item that opens elsewhere, once nobody edits a cell.
export function useFollowOpened<Row>(
  props: SurfaceProps<Row>,
  {
    activeColumn,
    activeRow,
    editSession,
    view,
    visibleHeight,
  }: Pick<
    GridView<Row>,
    'activeColumn' | 'activeRow' | 'editSession' | 'view' | 'visibleHeight'
  >,
  { range, goTo, revealActive }: CellCursor<Row>,
) {
  const { embedded, opened, rowCount } = props
  const [ownFollow] = useState(createOpenedTracker)
  const followOpened = embedded?.followOpened ?? ownFollow
  const editingSchedule = embedded?.editingSchedule === true
  const height = embedded?.sharedVertical.visibleHeight ?? visibleHeight
  const follow = useEffectEvent(() => {
    const blocked =
      editingSchedule ||
      editSession.status === 'editing' ||
      height <= 0 ||
      view.count !== rowCount
    if (
      !followOpened(opened?.id, blocked) ||
      !opened ||
      opened.index === activeRow
    )
      return
    range.interrupt()
    goTo(opened.index, activeColumn)
    revealActive(opened.index)
  })
  useLayoutEffect(() => {
    follow()
  }, [
    opened?.id,
    editSession.status,
    editingSchedule,
    height,
    view.count,
    rowCount,
  ])
}
