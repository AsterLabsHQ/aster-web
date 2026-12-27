import { HttpError } from '@aster/transport'
import { connectSavedViews } from '@aster/transport/record-list'
import type { SavedViewsApi, ViewRefusal } from '@aster/work-items'
import { settle, type Server } from './guard'

function viewRefusal(error: unknown): ViewRefusal {
  if (error instanceof HttpError) {
    if (error.recovery === 'diff') return 'stale'
    if (error.status === 400) return 'invalid'
    if (error.status === 403) return 'forbidden'
    if (error.status === 404) return 'gone'
  } else if (
    error instanceof Error &&
    (error.message === 'TRANSPORT_BODY' ||
      error.message === 'TRANSPORT_PRECONDITION')
  )
    return 'invalid'
  return 'failed'
}

export function openSavedViews({ token, guard }: Server): SavedViewsApi {
  const api = connectSavedViews(token)
  const settled = settle(guard, viewRefusal)
  return {
    listSavedViews: async (projectId, signal) => {
      const views = await guard(api.listSavedViews(projectId, signal))
      return views.filter((view) => view.businessLineFilter === undefined)
    },
    getSavedView: async (projectId, viewId, signal) => {
      try {
        const view = await guard(api.getSavedView(projectId, viewId, signal))
        return view.businessLineFilter === undefined ? view : null
      } catch (error) {
        if (
          error instanceof HttpError &&
          (error.status === 403 || error.status === 404)
        )
          return null
        throw error
      }
    },
    createSavedView: (projectId, body) =>
      settled(api.createSavedView(projectId, body)),
    updateSavedView: (projectId, viewId, body) =>
      settled(api.updateSavedView(projectId, viewId, body)),
    deleteSavedView: (projectId, viewId, lifecycleRevision) =>
      settled(api.deleteSavedView(projectId, viewId, lifecycleRevision)),
  }
}
