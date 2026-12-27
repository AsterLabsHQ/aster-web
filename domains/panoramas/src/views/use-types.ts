import type { PanoramaApi, PanoramaItem } from '../data/api'
import { useSchemas } from '../data/schemas'

// The row names its type, but only the published schema says whether it is a task.
export function useTypes(
  api: PanoramaApi,
  rows: ReadonlyMap<number, PanoramaItem>,
) {
  const ids = Array.from(rows.values(), (row) => row.project.id)
  const { byProject, retry } = useSchemas(api, ids)
  return {
    find: ({ project, record }: PanoramaItem) =>
      byProject.get(project.id)?.get(record.typeId),
    retry,
  }
}
