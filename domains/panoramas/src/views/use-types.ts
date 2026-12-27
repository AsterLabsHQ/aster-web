import { useAnswer } from '@aster/platform'
import type { PanoramaApi, PanoramaItem } from '../data/api'
import { loadSchemas } from '../data/schemas'

// The row names its type, but only the published schema says whether it is a task.
export function useTypes(
  api: PanoramaApi,
  rows: ReadonlyMap<number, PanoramaItem>,
) {
  const ids = [
    ...new Set(Array.from(rows.values(), (row) => row.project.id)),
  ].sort()
  const types = useAnswer({
    kind: 'window',
    name: ['panorama-types', ids],
    staleTime: 60_000,
    read: (signal) => loadSchemas(api, ids, signal),
    select: (loaded) =>
      new Map(
        loaded.map(({ projectId, types: all }) => [
          projectId,
          new Map(all.map((type) => [type.id, type])),
        ]),
      ),
  })
  return {
    find: ({ project, record }: PanoramaItem) =>
      types.state === 'ready'
        ? types.value.get(project.id)?.get(record.typeId)
        : undefined,
    retry: types.state === 'failed' ? types.onRetry : undefined,
  }
}
