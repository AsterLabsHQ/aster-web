import { ProjectGate } from '@aster/spaces'
import { ArchivePage } from '@aster/spaces/recycle-bin'
import { useState } from 'react'
import type { PlaceAt } from './addresses'
import { openArchive } from './server/archive'
import { useFrame } from './surroundings'

export function ArchiveRoute({
  place: { spaceId, projectId },
}: {
  place: PlaceAt<'/s/$spaceId/p/$projectId/archive'>
}) {
  const { places, api } = useFrame()
  const [archive] = useState(() => openArchive(api.server))
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {(workspace) => (
        <ArchivePage places={places} workspace={workspace} api={archive} />
      )}
    </ProjectGate>
  )
}
