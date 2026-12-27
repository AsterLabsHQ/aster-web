import { BoardsPage, BoardPage } from '@aster/metrics'
import { ProjectGate } from '@aster/spaces'
import { useState } from 'react'
import type { PlaceAt } from './addresses'
import { part } from './part'
import { openMetricBoards } from './server/metric-boards'
import { openMembers } from './server/members'
import { useFrame } from './surroundings'

const Work = part(async () => (await import('./work')).WorkDrawer)
const Tools = part(async () => (await import('./work')).WorkFilterTools)

export function BoardsRoute({
  place: { spaceId, projectId },
}: {
  place: PlaceAt<'/s/$spaceId/p/$projectId/boards'>
}) {
  const { places, api } = useFrame()
  const [boards] = useState(() => openMetricBoards(api.server))
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ project, role }) => (
        <BoardsPage
          api={boards}
          project={project}
          admin={role === 'admin'}
          sidebarButton={places.sidebarButton}
          onTitle={places.onTitle}
          linkTo={(id) => places.links.projectBoard(spaceId, projectId, id)}
        />
      )}
    </ProjectGate>
  )
}

export function BoardRoute({
  place: { spaceId, projectId, boardId },
}: {
  place: PlaceAt<'/s/$spaceId/p/$projectId/boards/$boardId'>
}) {
  const { places, api } = useFrame()
  const [boards] = useState(() => openMetricBoards(api.server))
  const [members] = useState(() => openMembers(api.server).project.list)
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {({ project, types }) => (
        <BoardPage
          api={boards}
          boardId={boardId}
          types={types}
          project={project}
          members={members}
          sidebarButton={places.sidebarButton}
          onTitle={places.onTitle}
          all={places.links.projectBoards(spaceId, projectId)}
          withFilter={(render) => (
            <Tools waiting={null}>
              {(Filter) => <Filter>{render}</Filter>}
            </Tools>
          )}
          renderItem={(opened) => (
            <Work waiting={null}>{(Drawer) => <Drawer opened={opened} />}</Work>
          )}
        />
      )}
    </ProjectGate>
  )
}
