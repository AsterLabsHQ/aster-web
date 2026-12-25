import type { Message } from '@aster/i18n/work-items'
import type { ComponentType, ReactElement } from 'react'
import { createPart } from './part'
import { PartLoader } from './part-loader'
import type { WorkItemView } from './types'
import type { BoardContext, DaysContext, ViewContext } from './view-props'

type View<Id extends WorkItemView = WorkItemView> = {
  readonly id: Id
  readonly name: Message
  // The page offers a view only when these items have what it shows.
  readonly fits: (context: ViewContext) => boolean
  readonly render: (context: ViewContext) => ReactElement | undefined
}

function view<Id extends WorkItemView, Context extends ViewContext>(
  id: Id,
  name: Message,
  needs: (context: ViewContext) => Context | undefined,
  bring: () => Promise<{
    default: ComponentType<{ readonly context: Context }>
  }>,
): View<Id> {
  const part = createPart(bring)
  return {
    id,
    name,
    fits: (context) => needs(context) !== undefined,
    render: (context) => {
      const own = needs(context)
      return own && <PartLoader key={id} part={part} context={own} />
    },
  }
}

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
      days && context.schema.roles.schedule !== undefined
        ? { ...context, days }
        : undefined,
    () => import('./views/calendar-view'),
  ),
}

// Every way to look at the items, in the order of the tabs. The first one always fits.
export const views: readonly View[] = Object.values(all)
