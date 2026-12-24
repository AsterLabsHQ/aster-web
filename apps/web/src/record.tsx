import { useVisit } from '@aster/search'
import { ProjectGate, moduleIcon, type Places } from '@aster/spaces'
import { RecordPage } from '@aster/work-items'
import { useState } from 'react'
import type { Api } from './composition'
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
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ role, types, modules }) => (
        <RecordPage
          api={records}
          place={{ projectId, recordId }}
          types={types}
          readOnly={role === 'viewer'}
          me={me}
          mark={(typeId) =>
            moduleIcon(modules.find((one) => one.typeId === typeId)?.icon)
          }
          sidebarButton={places.sidebarButton}
          onTitle={places.onTitle}
          onLeave={places.links.project(spaceId, projectId).onFollow}
        />
      )}
    </ProjectGate>
  )
}
