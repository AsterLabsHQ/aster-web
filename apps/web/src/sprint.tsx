import { SprintOverview } from '@aster/work-items/sprints'
import { useState } from 'react'
import { openSprints } from './server/sprints'
import { useFrame, type OpenedRecord } from './surroundings'

// How the sprint goes that the item is.
export function SprintPart({
  item: { workspace, recordId, readOnly },
}: {
  item: OpenedRecord
}) {
  const { api, places } = useFrame()
  const [sprints] = useState(() => openSprints(api.server))
  const { id, spaceId } = workspace.project
  return (
    <SprintOverview
      api={sprints}
      place={{ projectId: id, recordId }}
      types={workspace.types}
      readOnly={readOnly}
      linkTo={(item) => places.links.record(spaceId, id, item)}
    />
  )
}
