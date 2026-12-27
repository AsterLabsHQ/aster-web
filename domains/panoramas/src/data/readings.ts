import type { Reading } from '@aster/platform'
import type {
  PanoramaApi,
  SourceType,
  PanoramaView,
  Refusal,
  Access,
  Roster,
} from './api'

export function schemaReading(
  api: Pick<PanoramaApi, 'schema'>,
  projectId: string,
): Reading<{ readonly types: readonly SourceType[] }> {
  return {
    kind: 'metadata',
    name: ['panorama-schema', projectId],
    staleTime: 60000,
    read: (signal) => api.schema(projectId, signal),
  }
}

export function viewReading(
  api: PanoramaApi,
  id: string | undefined,
): Reading<PanoramaView | Refusal> {
  return {
    kind: 'detail',
    name: ['panorama', id],
    staleTime: 0,
    read: async (signal) => {
      if (id === undefined) throw Error('PANORAMA_MISSING')
      const view = await api.get(id, signal)
      if (view === 'failed') throw Error('PANORAMA_READ')
      return view
    },
  }
}
export function accessReading(
  api: PanoramaApi,
  id: string,
): Reading<Access | Refusal> {
  return {
    kind: 'detail',
    name: ['panorama-access', id],
    staleTime: 0,
    read: async (signal) => {
      const result = await api.access(id, signal)
      if (result === 'failed') throw Error('ACCESS_READ')
      return result
    },
  }
}
export function listReading(
  api: PanoramaApi,
): Reading<readonly PanoramaView[]> {
  return { kind: 'metadata', name: ['panoramas'], staleTime: 0, read: api.list }
}
export function rosterReading(
  api: PanoramaApi,
  spaceId: string,
): Reading<Roster> {
  return {
    kind: 'detail',
    name: ['panorama-roster', spaceId],
    staleTime: 0,
    read: (signal) => api.roster(spaceId, signal),
  }
}
export const identity = <T>(value: T) => value
