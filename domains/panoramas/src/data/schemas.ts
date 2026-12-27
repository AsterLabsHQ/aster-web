import type { CancellationSignal } from '@aster/platform'
import type { PanoramaApi, SourceType } from './api'
import { schemaReading } from './readings'

type Schema = {
  readonly projectId: string
  readonly types: readonly SourceType[]
}

export async function loadSchemas(
  api: PanoramaApi,
  ids: readonly string[],
  signal: CancellationSignal,
) {
  const loaded: Schema[] = []
  // A saved view can span 200 projects. Only ask for a few at a time.
  for (let i = 0; i < ids.length; i += 4) {
    if (signal.aborted) break
    const batch = await Promise.all(
      ids.slice(i, i + 4).map(async (projectId) => {
        const { types } = await schemaReading(api, projectId).read(signal)
        return { projectId, types }
      }),
    )
    loaded.push(...batch)
  }
  return loaded
}
