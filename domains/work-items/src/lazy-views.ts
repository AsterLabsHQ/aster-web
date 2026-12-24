import { createPart } from './part'
import type { BoardContext, ViewContext } from './view-props'

export const tableView = createPart<ViewContext>(
  () => import('./views/table-view'),
)
export const ganttView = createPart<ViewContext>(
  () => import('./views/gantt-view'),
)
export const boardView = createPart<BoardContext>(
  () => import('./views/board-view'),
)
