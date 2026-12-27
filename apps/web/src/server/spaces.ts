import { newKey } from '@aster/platform/browser'
import type { PlaceRefusal, SpacesApi } from '@aster/spaces'
import { HttpError } from '@aster/transport'
import { connectPlaces } from '@aster/transport/places'
import type { RecordType } from '@aster/work-items'
import { orNull, settle, type Server } from './guard'

function placeRefusal(error: unknown): PlaceRefusal {
  if (!(error instanceof HttpError))
    // The contract does not allow it, so it was not even sent.
    return error instanceof Error && error.message === 'TRANSPORT_BODY'
      ? 'invalid'
      : 'failed'
  switch (error.status) {
    case 400:
      return 'invalid'
    case 403:
      return 'forbidden'
    case 404:
      return 'gone'
    default:
      return 'failed'
  }
}

// A type of a project, with everything that its pages need.
export type ProjectType = RecordType & {
  readonly disabled?: boolean
  readonly workTimeTracking?: 'disabled' | 'work_item' | 'node' | 'all'
  readonly teamWorkTime?: boolean
  readonly isSprint?: boolean
}

export function openSpaces({ token, guard }: Server): SpacesApi<ProjectType> {
  const api = connectPlaces(token)
  const settled = settle(guard, placeRefusal)
  return {
    listSpaces: (signal) => guard(api.listSpaces(signal)),
    listProjects: (signal) => guard(api.listProjects(signal)),
    readWorkspace: (projectId, signal) =>
      orNull(guard(api.readWorkspace(projectId, signal))),
    createSpace: (key, name) => settled(api.createSpace(key, { name })),
    listTemplates: (signal) => guard(api.listProjectTemplates(signal)),
    createProject: (key, project) => settled(api.createProject(key, project)),
    newKey,
  }
}
