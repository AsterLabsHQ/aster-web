import { useVisit } from '@aster/search'
import { ProjectGate, moduleIcon, type Places } from '@aster/spaces'
import { RecordPage } from '@aster/work-items'
import { useState } from 'react'
import type { Api } from './composition'
import { useRecordParts } from './record-parts'
import { openRecords } from './server/records'
import { openSearch } from './server/search'

// The page of one work item, with the part of its project that it needs.
export function RecordRoute({
  places,
  api,
  me,
  spaceId,
  projectId,
  recordId,
}: {
  places: Places
  api: Api
  me: string
  spaceId: string
  projectId: string
  recordId: string
}) {
  const [records] = useState(() => openRecords(api.server))
  const [search] = useState(() => openSearch(api.server))
  useVisit(search, { projectId, recordId })
  const partsOf = useRecordParts(places, api, me, recordId)
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {(workspace) => (
        <RecordPage
          api={records}
          place={{ projectId, recordId }}
          types={workspace.types}
          readOnly={workspace.role === 'viewer'}
          me={me}
          mark={(typeId) =>
            moduleIcon(
              workspace.modules.find((one) => one.typeId === typeId)?.icon,
            )
          }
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
