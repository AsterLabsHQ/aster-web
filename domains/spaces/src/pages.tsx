import { useMessages } from '@aster/i18n'
import { EmptyState, Place, PlaceList, SpaceIcon } from '@aster/ui'
import { FolderKanban } from '@aster/ui/icons'
import type { ReactNode } from 'react'
import {
  useProjects,
  useSpaces,
  useWorkspace,
  type ItemType,
  type Workspace,
} from './data/places'
import { Missing, PlacePage } from './place-page'
import { moduleIcon } from './module-icon'
import { spaceIcon, type Places } from './places'

export function SpacesPage({ places }: { places: Places }) {
  const t = useMessages()
  const spaces = useSpaces(places.api)
  return (
    <PlacePage
      places={places}
      title={t('shellSpaces')}
      kind={t('shellSpaces')}
      answer={spaces}
    >
      {(list) =>
        list.length === 0 ? (
          <EmptyState
            level={2}
            icon="LayoutGrid"
            title={t('spacesNone')}
            description={t('spacesNoneDetail')}
          />
        ) : (
          <PlaceList label={t('shellSpaces')}>
            {list.map((space) => (
              <Place
                key={space.id}
                to={places.links.space(space.id)}
                mark={<SpaceIcon icon={spaceIcon(space)} />}
                text={space.name}
              />
            ))}
          </PlaceList>
        )
      }
    </PlacePage>
  )
}

export function SpacePage({
  places,
  spaceId,
}: {
  places: Places
  spaceId: string
}) {
  const t = useMessages()
  const spaces = useSpaces(places.api)
  const projects = useProjects(places.api, spaceId)
  const loaded = spaces.state === 'ready'
  const space = loaded
    ? spaces.value.find(({ id }) => id === spaceId)
    : undefined
  if (!space)
    return (
      <PlacePage
        places={places}
        title={loaded ? t('spaceGone') : undefined}
        kind={t('space')}
        answer={spaces}
      >
        {() => <Missing places={places} />}
      </PlacePage>
    )
  return (
    <PlacePage
      places={places}
      title={space.name}
      kind={t('space')}
      mark={<SpaceIcon icon={spaceIcon(space)} />}
      answer={projects}
    >
      {(list) =>
        list.length === 0 ? (
          <EmptyState
            level={2}
            icon="FolderKanban"
            title={t('projectsNone')}
            description={t('projectsNoneDetail')}
          />
        ) : (
          <PlaceList label={t('shellProjects')}>
            {list.map(({ id, name }) => (
              <Place
                key={id}
                to={places.links.project(spaceId, id)}
                mark={<FolderKanban />}
                text={name}
              />
            ))}
          </PlaceList>
        )
      }
    </PlacePage>
  )
}

function Modules({
  places,
  workspace: { project, modules: all },
}: {
  places: Places
  workspace: Workspace
}) {
  const t = useMessages()
  const modules = all.filter(({ hidden }) => hidden !== true)
  if (modules.length === 0)
    return (
      <EmptyState
        level={2}
        icon="Shapes"
        title={t('modulesNone')}
        description={t('modulesNoneDetail')}
      />
    )
  return (
    <PlaceList label={t('modules')}>
      {modules.map(({ id, name, icon }) => (
        <Place
          key={id}
          to={places.links.module(project.spaceId, project.id, id)}
          mark={moduleIcon(icon)}
          text={name}
        />
      ))}
    </PlaceList>
  )
}

// Shows what belongs to a project, once it is there.
export function ProjectGate<Type extends ItemType>({
  places,
  spaceId,
  projectId,
  children,
}: {
  places: Places<Type>
  spaceId: string
  projectId: string
  children: (workspace: Workspace<Type>) => ReactNode
}) {
  const t = useMessages()
  const projects = useProjects(places.api, spaceId)
  const answer = useWorkspace(places.api, projectId)
  // An address that names another space is as wrong as one that names no project.
  if (answer.state === 'ready' && answer.value?.project.spaceId === spaceId)
    return children(answer.value)
  const missing = answer.state === 'ready'
  const listed =
    projects.state === 'ready'
      ? projects.value.find(({ id }) => id === projectId)
      : undefined
  return (
    <PlacePage
      places={places}
      title={missing ? t('projectGone') : listed?.name}
      kind={t('project')}
      mark={missing ? undefined : <FolderKanban />}
      answer={answer}
    >
      {() => <Missing places={places} />}
    </PlacePage>
  )
}

export function ProjectPage<Type extends ItemType>({
  places,
  spaceId,
  projectId,
  actions,
}: {
  places: Places<Type>
  spaceId: string
  projectId: string
  // What a person can do in the project.
  actions: (workspace: Workspace<Type>) => ReactNode
}) {
  const t = useMessages()
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {(workspace) => (
        <PlacePage
          places={places}
          title={workspace.project.name}
          kind={t('project')}
          mark={<FolderKanban />}
          actions={actions(workspace)}
          answer={{ state: 'ready', value: workspace }}
        >
          {(value) => <Modules places={places} workspace={value} />}
        </PlacePage>
      )}
    </ProjectGate>
  )
}
