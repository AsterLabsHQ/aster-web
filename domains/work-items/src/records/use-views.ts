import {
  useAnswer,
  useKept,
  useOnScreen,
  useQueue,
  type Answer,
  type Reading,
} from '@aster/platform'
import type {
  NewView,
  SavedView,
  SavedViewsApi,
  ViewEdit,
  ViewRefusal,
} from './view-types'

function viewsReading(
  api: SavedViewsApi,
  projectId: string,
): Reading<readonly SavedView[]> {
  return {
    kind: 'metadata',
    name: ['views', projectId],
    staleTime: 60_000,
    read: (signal) => api.listSavedViews(projectId, signal),
  }
}

function viewReading(
  api: SavedViewsApi,
  projectId: string,
  id: string | undefined,
): Reading<SavedView | null> {
  return {
    kind: 'metadata',
    name: ['views', projectId, id],
    staleTime: 0,
    read: (signal) =>
      id === undefined
        ? Promise.resolve(null)
        : api.getSavedView(projectId, id, signal),
  }
}

const available = (view: SavedView) =>
  (view.mode === 'list' || view.mode === 'board') &&
  view.canQuery &&
  view.typeId !== undefined

// Read the addressed view independently. Its permissions or even its type may have changed.
export function useSavedViews(
  api: SavedViewsApi,
  projectId: string,
  id: string | undefined,
): Answer<{
  readonly views: readonly SavedView[]
  readonly current: SavedView | undefined
}> {
  const list = useAnswer({
    ...viewsReading(api, projectId),
    select: (items) => items.filter(available),
  })
  const detail = useAnswer({
    ...viewReading(api, projectId, id),
    select: (view) => (view && available(view) ? view : null),
  })
  if (list.state !== 'ready') return list
  if (id === undefined)
    return { state: 'ready', value: { views: list.value, current: undefined } }
  if (detail.state !== 'ready') return detail
  const current = detail.value ?? undefined
  const views = list.value.flatMap((view) =>
    view.id === id ? (current ?? []) : view,
  )
  if (current && !views.some((view) => view.id === id)) views.push(current)
  return { state: 'ready', value: { views, current } }
}

export type ViewCommand =
  | { readonly kind: 'create'; readonly body: NewView }
  | { readonly kind: 'save' | 'rename'; readonly body: ViewEdit }
  | { readonly kind: 'delete'; readonly revision: string }

// Refresh the list and its open detail together, even when the person has since left.
export function useViewWrites(
  api: SavedViewsApi,
  projectId: string,
  id: string | undefined,
  onDeleted: () => void,
) {
  const list = useKept(viewsReading(api, projectId))
  const detail = useKept(viewReading(api, projectId, id))
  const enqueue = useQueue()
  const present = useOnScreen()
  async function send(
    command: ViewCommand,
  ): Promise<SavedView | ViewRefusal | undefined> {
    if (command.kind === 'create')
      return api.createSavedView(projectId, command.body)
    if (id === undefined) return 'gone'
    if (command.kind === 'delete')
      return api.deleteSavedView(projectId, id, command.revision)
    return api.updateSavedView(projectId, id, command.body)
  }
  return {
    refresh: list.refresh,
    readCurrent: detail.read,
    write: (command: ViewCommand) =>
      enqueue(async () => {
        if (!present()) return 'failed' as const
        const answer = await send(command)
        if (typeof answer === 'string') {
          if (
            answer === 'stale' ||
            answer === 'gone' ||
            answer === 'forbidden' ||
            answer === 'bound'
          )
            await list.refresh()
          return answer
        }
        if (answer) {
          const next = answer
          if (next.id === id) detail.change(() => next)
          list.change((items) =>
            command.kind === 'create'
              ? [...items.filter((item) => item.id !== next.id), next]
              : items.map((item) => (item.id === next.id ? next : item)),
          )
        } else {
          if (present()) onDeleted()
          list.change((items) => items.filter((item) => item.id !== id))
          detail.change(() => null)
        }
        await list.refresh()
        return answer
      }),
  }
}
