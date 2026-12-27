import { useAnswer } from '@aster/platform'
import type {
  PanoramaApi,
  PanoramaView,
  Project,
  Source,
  SourceType,
} from '../data/api'
import { identity, schemaReading } from '../data/readings'
import { loadSchemas } from '../data/schemas'
import { sourceKey } from './columns'
import type { SourceDraft } from './model'

export function useTypes(api: PanoramaApi, projectId: string) {
  return useAnswer({
    ...schemaReading(api, projectId),
    select: (schema) => schema.types,
  })
}

function buildCatalog(
  schemas: Awaited<ReturnType<typeof loadSchemas>>,
  visible: ReadonlySet<string>,
  saved: readonly Source[],
  sources: readonly SourceDraft[],
) {
  const catalog = new Map<string, SourceType>()
  const byProject = new Map(
    schemas.map(({ projectId, types }) => [projectId, types]),
  )
  for (const source of saved) {
    const type = byProject
      .get(source.projectId)
      ?.find(({ id }) => id === source.typeId)
    if (type) catalog.set(sourceKey(source), type)
  }
  for (const source of sources) {
    if (source.selected && visible.has(source.projectId))
      catalog.set(sourceKey(source), source.selected)
  }
  return catalog
}

export function useCatalog(
  api: PanoramaApi,
  projects: readonly Project[],
  current: PanoramaView | undefined,
  sources: readonly SourceDraft[],
) {
  const visible = new Set(projects.map(({ id }) => id))
  const saved = current?.sources ?? []
  const ids = [
    ...new Set(
      saved.map((one) => one.projectId).filter((id) => visible.has(id)),
    ),
  ].sort()
  const answer = useAnswer({
    kind: 'preview',
    name: ['panorama-editor', current?.id, current?.revision, ids],
    staleTime: 60000,
    read: (signal) => loadSchemas(api, ids, signal),
    select: identity,
  })
  const catalog = buildCatalog(
    answer.state === 'ready' ? answer.value : [],
    visible,
    saved,
    sources,
  )
  return { answer, catalog }
}
