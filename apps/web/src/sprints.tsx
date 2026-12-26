import { useMessages } from '@aster/i18n/web'
import { ProjectGate } from '@aster/spaces'
import { SprintPage, SprintsPage } from '@aster/work-items/sprints'
import { useState } from 'react'
import type { PlaceAt } from './addresses'
import { NewItem } from './new-item'
import { part } from './part'
import { openSprints } from './server/sprints'
import { useFrame } from './surroundings'

const Work = part(async () => (await import('./work')).WorkDrawer)

export function SprintsRoute({
  place: { spaceId, projectId },
}: {
  place: PlaceAt<'/s/$spaceId/p/$projectId/sprints'>
}) {
  const { places, api, me } = useFrame()
  const t = useMessages()
  const [sprints] = useState(() => openSprints(api.server))
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {(workspace) => (
        <SprintsPage
          api={sprints}
          project={workspace.project}
          types={workspace.types}
          sidebarButton={places.sidebarButton}
          onTitle={places.onTitle}
          linkTo={(id) => places.links.projectSprint(spaceId, projectId, id)}
          actions={(onChanged) => (
            <NewItem
              places={places}
              api={api}
              me={me}
              label={t('sprintNew')}
              workspace={{
                ...workspace,
                types: workspace.types.filter(
                  ({ isSprint = false }) => isSprint,
                ),
              }}
              onCreated={onChanged}
            />
          )}
        />
      )}
    </ProjectGate>
  )
}

export function SprintRoute({
  place: { spaceId, projectId, sprintId },
}: {
  place: PlaceAt<'/s/$spaceId/p/$projectId/sprints/$sprintId'>
}) {
  const { places, api } = useFrame()
  const [sprints] = useState(() => openSprints(api.server))
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ types, role }) => (
        <SprintPage
          api={sprints}
          place={{ projectId, recordId: sprintId }}
          types={types}
          readOnly={role === 'viewer'}
          sidebarButton={places.sidebarButton}
          onTitle={places.onTitle}
          linkTo={(id) => places.links.record(spaceId, projectId, id)}
          all={places.links.projectSprints(spaceId, projectId)}
          renderItem={(opened) => (
            <Work waiting={null}>
              {(WorkDrawer) => <WorkDrawer opened={opened} />}
            </Work>
          )}
        />
      )}
    </ProjectGate>
  )
}
