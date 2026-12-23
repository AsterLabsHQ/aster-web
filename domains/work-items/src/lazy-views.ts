import { createPart } from './part'
import type { WorkItemView } from './types'
import type { ViewContext } from './view-props'

const table = createPart<ViewContext>(() => import('./views/table-view'))
const gantt = createPart<ViewContext>(() => import('./views/gantt-view'))
const board = createPart<ViewContext>(() => import('./views/board-view'))

export function viewPart(view: WorkItemView) {
  switch (view) {
    case 'table':
      return table
    case 'gantt':
      return gantt
    case 'board':
      return board
  }
}
