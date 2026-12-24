import { ProjectGate, moduleIcon } from '@aster/spaces'
import { RecordPage, type RecordsApi } from '@aster/work-items'
import type { ItemPlaces } from './composition'

// The page of one work item, with the part of its project that it needs.
export function RecordRoute({
  places,
  records,
  me,
  spaceId,
  projectId,
  recordId,
}: {
  places: ItemPlaces
  records: RecordsApi
  me: string
  spaceId: string
  projectId: string
  recordId: string
}) {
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
