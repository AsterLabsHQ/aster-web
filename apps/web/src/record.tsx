import { useVisit } from '@aster/search'
import { ProjectGate, moduleIcon, type Places } from '@aster/spaces'
import { RecordPage } from '@aster/work-items'
import type { Api } from './composition'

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
  useVisit(api.search, { projectId, recordId })
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ role, types, modules }) => (
        <RecordPage
          api={api.records}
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
