import type { ComponentType } from 'react'
import type { WorkItemView } from './types'
import type { ViewProps } from './view-props'

type View = ComponentType<ViewProps>

function importView(view: WorkItemView): Promise<{ default: View }> {
  switch (view) {
    case 'table':
      return import('./views/table-view')
    case 'gantt':
      return import('./views/gantt-view')
    case 'board':
      return import('./views/board-view')
  }
}

const loaded = new Map<WorkItemView, View>()

// A view that was shown before is there at once.
export function loadedView(view: WorkItemView) {
  return loaded.get(view)
}

export async function loadView(view: WorkItemView) {
  const { default: View } = await importView(view)
  loaded.set(view, View)
  return View
}
