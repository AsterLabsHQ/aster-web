import type { PlaceAt } from './addresses'
import { useMessages } from '@aster/i18n/web'
import { ProjectPage, SpacePage, SpacesPage } from '@aster/spaces'
import {
  Button,
  IconButton,
  Menu,
  MenuItem,
  MenuSeparator,
  type MenuProps,
} from '@aster/ui'
import { useState } from 'react'
import { NewItem } from './new-item'
import { NewProject, NewSpace } from './new-place'
import { part } from './part'
import { useFrame, type Project, type Surroundings } from './surroundings'

const RecycleProject = part(
  async () => (await import('./recycle-bin')).RecycleProjectDialog,
)

export function SpacesRoute() {
  const { places, api } = useFrame()
  const t = useMessages()
  return (
    <SpacesPage
      places={places}
      actions={(render) => (
        <NewSpace places={places} api={api}>
          {(placeActions) =>
            render({
              ...placeActions,
              header: (
                <>
                  <Button
                    variant="secondary"
                    onClick={places.links.recycleBin.onFollow}
                  >
                    {t('recycleBin')}
                  </Button>
                  {placeActions.header}
                </>
              ),
            })
          }
        </NewSpace>
      )}
    />
  )
}

export function SpaceRoute({
  place: { spaceId },
}: {
  place: PlaceAt<'/s/$spaceId'>
}) {
  const { places, api } = useFrame()
  return (
    <SpacePage
      places={places}
      spaceId={spaceId}
      actions={(space, render) => (
        <NewProject key={space.id} places={places} api={api} space={space}>
          {render}
        </NewProject>
      )}
    />
  )
}

function ProjectMore({
  places,
  api,
  workspace: { project, role },
}: Pick<Surroundings, 'places' | 'api'> & { workspace: Project }) {
  const t = useMessages()
  const [trigger] = useState<NonNullable<MenuProps['triggerRef']>>({
    current: null,
  })
  const [state, setState] = useState<{ open: boolean }>()
  const archive = places.links.projectArchive(project.spaceId, project.id)
  return (
    <>
      <Menu
        align="end"
        label={t('recycleMore')}
        triggerRef={trigger}
        trigger={{
          iconOnly: true,
          icon: 'Ellipsis',
          label: t('recycleMore'),
        }}
      >
        <MenuItem icon="Box" onSelect={archive.onFollow}>
          {t('projectArchive')}
        </MenuItem>
        {role === 'admin' && (
          <>
            <MenuSeparator />
            <MenuItem
              tone="destructive"
              onSelect={() => {
                setState({ open: true })
              }}
            >
              {t('recycleMove')}
            </MenuItem>
          </>
        )}
      </Menu>
      {role === 'admin' && state && (
        <RecycleProject waiting={null}>
          {(RecycleProjectDialog) => (
            <RecycleProjectDialog
              places={places}
              api={api}
              project={project}
              open={state.open}
              returnFocus={trigger}
              onClose={() => {
                setState({ open: false })
              }}
              onClosed={() => {
                setState(undefined)
              }}
            />
          )}
        </RecycleProject>
      )}
    </>
  )
}

export function ProjectRoute({
  place: { spaceId, projectId },
}: {
  place: { readonly projectId: string; readonly spaceId?: string }
}) {
  const { places, api, me } = useFrame()
  const t = useMessages()
  return (
    <ProjectPage
      places={places}
      spaceId={spaceId}
      projectId={projectId}
      actions={(workspace) => {
        const home = workspace.project.spaceId
        return (
          <>
            <IconButton
              icon="ChartColumn"
              label={t('projectBoards')}
              onClick={places.links.projectBoards(home, projectId).onFollow}
            />
            {workspace.types.some(({ isSprint = false }) => isSprint) && (
              <IconButton
                icon="Rocket"
                label={t('sprints')}
                onClick={places.links.projectSprints(home, projectId).onFollow}
              />
            )}
            <IconButton
              icon="User"
              label={t('members')}
              onClick={places.links.projectMembers(home, projectId).onFollow}
            />
            {workspace.role === 'admin' && (
              <IconButton
                icon="Settings"
                label={t('settings')}
                onClick={places.links.projectSettings(home, projectId).onFollow}
              />
            )}
            <ProjectMore
              key={projectId}
              places={places}
              api={api}
              workspace={workspace}
            />
            <NewItem
              key={projectId}
              places={places}
              api={api}
              me={me}
              workspace={workspace}
            />
          </>
        )
      }}
    />
  )
}
