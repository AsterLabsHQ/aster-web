import { ProjectGate } from '@aster/spaces'
import { ActionList } from '@aster/ui'
import { part } from './part'
import { ArchivePage } from '@aster/spaces/recycle-bin'
import { useState } from 'react'
import type { PlaceAt } from './addresses'
import { openArchive } from './server/archive'
import { useFrame } from './surroundings'

const Actions = part(
  async () => (await import('./archive-selection')).ArchiveSelection,
)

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
        <ArchivePage
          places={places}
          workspace={workspace}
          api={archive}
          renderSelection={({
            list,
            items,
            source,
            configRevision,
            refresh,
          }) => (
            <Actions
              waiting={
                <ActionList
                  label={list.label}
                  rows={list.rows}
                  footer={list.footer}
                  empty={list.empty}
                />
              }
            >
              {(Selection) => (
                <Selection
                  list={list}
                  items={items}
                  source={source}
                  configRevision={configRevision}
                  refresh={refresh}
                  projectId={projectId}
                  spaceId={spaceId}
                />
              )}
            </Actions>
          )}
        />
      )}
    </ProjectGate>
  )
}
