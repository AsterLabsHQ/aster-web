import { newKey } from '@aster/platform/browser'
import { ArchiveSelection as ArchiveActions } from '@aster/work-items/archive'
import { useState, type ComponentProps } from 'react'
import { openBulk } from './server/bulk'
import { useFrame } from './surroundings'

type ArchiveProps = Omit<ComponentProps<typeof ArchiveActions>, 'api'> & {
  spaceId: string
}
export function ArchiveSelection({
  spaceId,
  projectId,
  items,
  configRevision,
  source,
  list,
  refresh,
}: ArchiveProps) {
  const { places, api, runBeside } = useFrame()
  const [bulk] = useState(() => openBulk(api.server))
  const linkTo = (id: string) => places.links.record(spaceId, projectId, id)
  return (
    <ArchiveActions
      api={{ newKey, bulk, watch: runBeside, linkTo }}
      projectId={projectId}
      items={items}
      configRevision={configRevision}
      source={source}
      list={list}
      refresh={refresh}
    />
  )
}
