import { useAnswers } from '@aster/platform'
import type { PanoramaApi } from './api'
import { schemaReading } from './readings'

const schemaReads = { concurrency: 4 }
type Schema = Awaited<ReturnType<PanoramaApi['schema']>>

export function typesById({ types }: Schema) {
  return new Map(types.map((type) => [type.id, type]))
}

export function useSchemas(api: PanoramaApi, projects: readonly string[]) {
  const readings = new Map(
    Array.from(
      new Set(projects),
      (id) => [id, schemaReading(api, id)] as const,
    ),
  )
  const { values, loading, retry } = useAnswers(
    schemaReads,
    readings,
    typesById,
  )
  return { byProject: values, loading, retry }
}
