import type { PanoramaApi, Refusal, BinApi } from '@aster/panoramas'
import { newKey } from '@aster/platform/browser'
import { HttpError } from '@aster/transport'
import { connectPanoramas } from '@aster/transport/panoramas'
import { connectPeople } from '@aster/transport/people'
import { connectLifecycle } from '@aster/transport/records'
import { settle, type Server } from './guard'

export function panoramaRefusal(error: unknown): Refusal {
  if (!(error instanceof HttpError)) {
    if (
      error instanceof Error &&
      (error.message === 'TRANSPORT_BODY' ||
        error.message === 'TRANSPORT_PRECONDITION')
    )
      return 'invalid'
    return 'failed'
  }
  if (error.status === 409) {
    switch (error.code) {
      case 'stale_panorama_view_revision':
        return 'stale'
      case 'stale_query_cursor':
        return 'cursor'
      case 'panorama_view_defaults_unavailable':
        return 'defaults'
      case 'panorama_view_source_unavailable':
        return 'source'
      case 'panorama_view_not_fixed':
        return 'membership'
    }
  }
  if (error.status === 403) return 'forbidden'
  if (error.status === 404) {
    if (error.code === 'panorama_view_source_unavailable') return 'source'
    if (error.code === 'record_not_found') return 'membership'
    return 'gone'
  }
  if (error.status === 413) return 'limit'
  if (error.status !== 400) return 'failed'
  switch (error.code) {
    case 'invalid_panorama_view_source':
      return 'source'
    case 'invalid_panorama_view_column':
      return 'mapping'
    case 'panorama_view_source_removal_requires_authority':
      return 'authority'
    case 'invalid_panorama_view_defaults':
      return 'defaults'
    case 'invalid_record_filter':
      return 'filter'
    case 'invalid_panorama_view_membership':
      return 'membership'
    case 'invalid_view_access':
      return 'access'
    case 'panorama_view_limit':
      return 'limit'
    default:
      return 'invalid'
  }
}

export function openPanoramas({ token, guard }: Server): PanoramaApi {
  const api = connectPanoramas(token)
  const records = connectLifecycle(token)
  const people = connectPeople(token)
  const request = settle(guard, panoramaRefusal)
  return {
    newId: newKey,
    schema: (id, signal) => guard(records.getProjectRecordSchema(id, signal)),
    list: (signal) => guard(api.listPanoramaViews(signal)),
    get: (id, signal) => request(api.getPanoramaView(id, signal)),
    query: (id, query, signal) =>
      request(api.queryPanoramaViewRecords(id, query, signal)),
    create: (input) => request(api.createPanoramaView(input)),
    edit: (id, input) => request(api.updatePanoramaView(id, input)),
    delete: (id, revision) => request(api.deletePanoramaView(id, revision)),
    remove: (id, revision, places) =>
      request(
        api.updatePanoramaViewMembership(id, {
          revision,
          removeRecords: [...places],
        }),
      ),
    access: (id, signal) => request(api.getPanoramaViewAccess(id, signal)),
    roster: async (spaceId, signal) => {
      const [members, groups] = await Promise.all([
        guard(people.listSpaceMembers(spaceId, signal)),
        guard(api.listSpacePermissionGroups(spaceId, signal)),
      ])
      return { members, groups }
    },
    grant: (id, input) => request(api.updatePanoramaViewAccess(id, input)),
  }
}

export function openPanoramaBin({ token, guard }: Server): BinApi {
  const api = connectPanoramas(token)
  const request = settle(guard, panoramaRefusal)
  return {
    list: (spaceId, cursor, signal) =>
      guard(
        api.listPanoramaViewRecycleBin(
          spaceId,
          { limit: 20, ...(cursor !== undefined && { cursor }) },
          signal,
        ),
      ),
    restore: (spaceId, id, revision) =>
      request(api.restorePanoramaViewFromRecycleBin(spaceId, id, { revision })),
  }
}
