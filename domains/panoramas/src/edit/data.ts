import { useState } from 'react'
import type {
  PanoramaApi,
  PanoramaView,
  Project,
  SourceType,
} from '../data/api'
import { useSchemas } from '../data/schemas'
import { sourceKey } from './columns'
import type { SourceDraft } from './model'

export function useCatalog(
  api: PanoramaApi,
  projects: readonly Project[],
  current: PanoramaView | undefined,
  sources: readonly SourceDraft[],
) {
  const [projectId, setProject] = useState<string>()
  const visible = new Set(projects.map(({ id }) => id))
  const saved = current?.sources ?? []
  const required = saved
    .map((one) => one.projectId)
    .filter((id) => visible.has(id))
  const picking = projectId !== undefined && visible.has(projectId)
  const { byProject, loading, retry } = useSchemas(
    api,
    picking ? [...required, projectId] : required,
  )
  const catalog = new Map<string, SourceType>()
  for (const source of saved) {
    const type = byProject.get(source.projectId)?.get(source.typeId)
    if (type) catalog.set(sourceKey(source), type)
  }
  for (const source of sources) {
    if (source.selected && visible.has(source.projectId))
      catalog.set(sourceKey(source), source.selected)
  }
  const missing = new Set(required.filter((id) => !byProject.has(id)))
  return {
    catalog,
    // Browsing another project's types must not block an unrelated save.
    ready: missing.size === 0,
    picker: {
      projectId,
      setProject,
      types: picking ? byProject.get(projectId) : undefined,
      missing,
      loading,
      retry,
    },
  }
}
