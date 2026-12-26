import type { ViewSchedule } from './records/view-types'
import type { WorkItemView } from './types'
import { view, type View } from './view-list'
import type { BoardContext, DaysContext } from './view-props'

// Every way to look at the items, in the order of the tabs. The first one always fits.
const all: { readonly [Id in WorkItemView]: View<Id> } = {
  table: view(
    'table',
    'tabTable',
    (context) => context,
    () => import('./views/table-view'),
  ),
  gantt: view(
    'gantt',
    'itemsGantt',
    (context) =>
      context.schema.roles.schedule === undefined ? undefined : context,
    () => import('./views/gantt-view'),
  ),
  board: view(
    'board',
    'tabBoard',
    ({ board, ...context }): BoardContext | undefined =>
      board && { ...context, board },
    () => import('./views/board-view'),
  ),
  calendar: view(
    'calendar',
    'tabCalendar',
    ({ days, ...context }): DaysContext | undefined =>
      days &&
      (days.calendar !== undefined ||
        context.schema.roles.schedule !== undefined)
        ? { ...context, days }
        : undefined,
    () => import('./views/calendar-view'),
  ),
}

export const views: readonly View[] = Object.values(all)
export const firstLook = all.table.id
export const isCalendar = (look: WorkItemView) => look === all.calendar.id

// A board is a mode of its own. Only list layouts go into schedule.
export function layoutOf(look: WorkItemView): ViewSchedule['layout'] {
  return look === all.board.id ? undefined : look
}
