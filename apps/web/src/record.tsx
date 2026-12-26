import type { PlaceAt } from './addresses'
import { useVisit } from '@aster/search'
import { ProjectGate } from '@aster/spaces'
import { EntryIcon } from '@aster/ui'
import { RecordPage } from '@aster/work-items'
import { useState } from 'react'
import { useRecordParts } from './record-parts'
import { openRecords } from './server/records'
import { openSearch } from './server/search'
import { useFrame } from './surroundings'

// The page of one work item, with the part of its project that it needs.
export function RecordRoute({
  place: { spaceId, projectId, recordId },
}: {
  place: PlaceAt<'/s/$spaceId/p/$projectId/r/$recordId'>
}) {
  const { places, api, me } = useFrame()
  const [records] = useState(() => openRecords(api.server))
  const [search] = useState(() => openSearch(api.server))
  useVisit(search, { projectId, recordId })
  const partsOf = useRecordParts(recordId)
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {(workspace) => (
        <RecordPage
          api={records}
          href={places.links.record(spaceId, projectId, recordId).href}
          archive={places.links.projectArchive(spaceId, projectId)}
          place={{ projectId, recordId }}
          types={workspace.types}
          readOnly={workspace.role === 'viewer'}
          me={me}
          mark={(typeId) => (
            <EntryIcon
              icon={
                workspace.modules.find((one) => one.typeId === typeId)?.icon
              }
            />
          )}
          flowOf={partsOf(workspace).flowOf}
          tabsOf={partsOf(workspace).tabsOf}
          sidebarButton={places.sidebarButton}
          onTitle={places.onTitle}
          onLeave={places.links.project(spaceId, projectId).onFollow}
        />
      )}
    </ProjectGate>
  )
}
