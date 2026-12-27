import { useMessages } from '@aster/i18n/spaces'
import {
  EmptyState,
  EntryIcon,
  Place,
  PlaceList,
  SpaceIcon,
  type EmptyStateProps,
} from '@aster/ui'
import { FolderKanban } from '@aster/ui/icons'
import type { ReactNode } from 'react'
import {
  useAllProjects,
  useProjects,
  useSpaces,
  useWorkspace,
  type ItemType,
  type Space,
  type Workspace,
} from './data/places'
import { Missing, PlacePage } from './place-page'
import { spaceIcon, type Places } from './places'

export type PlaceActions = {
  readonly header?: ReactNode
  readonly empty?: EmptyStateProps['action']
}

export function SpacesPage({
  places,
  actions,
}: {
  places: Places
  actions?: (render: (placeActions: PlaceActions) => ReactNode) => ReactNode
}) {
  const t = useMessages()
  const spaces = useSpaces(places.api)
  const content = (placeActions?: PlaceActions) => (
    <PlacePage
      places={places}
      title={t('shellSpaces')}
      kind={t('shellSpaces')}
      actions={spaces.state === 'ready' ? placeActions?.header : undefined}
      answer={spaces}
    >
      {(list) =>
        list.length === 0 ? (
          <EmptyState
            level={2}
            icon="LayoutGrid"
            title={t('spacesNone')}
            description={t('spacesNoneDetail')}
            action={placeActions?.empty}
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
  return actions ? actions(content) : content()
}

// Shows what belongs to a space, once it is there.
export function SpaceGate({
  places,
  spaceId,
  children,
}: {
  places: Places
  spaceId: string
  children: (space: Space, mark: ReactNode) => ReactNode
}) {
  const t = useMessages()
  const spaces = useSpaces(places.api)
  const loaded = spaces.state === 'ready'
  const space = loaded
    ? spaces.value.find(({ id }) => id === spaceId)
    : undefined
  if (space) return children(space, <SpaceIcon icon={spaceIcon(space)} />)
  if (loaded) return places.access({ kind: 'space', id: spaceId })
  return (
    <PlacePage
      places={places}
      title={undefined}
      kind={t('space')}
      answer={spaces}
    >
      {() => <Missing places={places} />}
    </PlacePage>
  )
}

type SpaceActions = (
  space: Space,
  render: (placeActions: PlaceActions) => ReactNode,
) => ReactNode

function SpaceContent({
  places,
  space,
  mark,
  actions,
}: {
  places: Places
  space: Space
  mark: ReactNode
  actions: SpaceActions | undefined
}) {
  const t = useMessages()
  const projects = useProjects(places.api, space.id)
  const content = (placeActions?: PlaceActions) => (
    <PlacePage
      places={places}
      title={space.name}
      kind={t('space')}
      mark={mark}
      actions={placeActions?.header}
      answer={projects}
    >
      {(list) =>
        list.length === 0 ? (
          <EmptyState
            level={2}
            icon="FolderKanban"
            title={t('projectsNone')}
            description={t('projectsNoneDetail')}
            action={placeActions?.empty}
          />
        ) : (
          <PlaceList label={t('shellProjects')}>
            {list.map(({ id, name }) => (
              <Place
                key={id}
                to={places.links.project(space.id, id)}
                mark={<FolderKanban />}
                text={name}
              />
            ))}
          </PlaceList>
        )
      }
    </PlacePage>
  )
  return actions ? actions(space, content) : content()
}

export function SpacePage({
  places,
  spaceId,
  actions,
}: {
  places: Places
  spaceId: string
  actions?: SpaceActions
}) {
  return (
    <SpaceGate places={places} spaceId={spaceId}>
      {(space, mark) => (
        <SpaceContent
          places={places}
          space={space}
          mark={mark}
          actions={actions}
        />
      )}
    </SpaceGate>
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
          mark={<EntryIcon icon={icon} />}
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
  review,
  children,
}: {
  places: Places<Type>
  spaceId: string | undefined
  projectId: string
  review?: boolean
  children: (workspace: Workspace<Type>, mark: ReactNode) => ReactNode
}) {
  const t = useMessages()
  const projects = useAllProjects(places.api)
  const answer = useWorkspace(places.api, projectId)
  // An address that names another space is as wrong as one that names no project.
  if (answer.state === 'ready') {
    if (!answer.value)
      return places.access({
        kind: 'project',
        id: projectId,
        ...(review === true && { review }),
      })
    if (spaceId === undefined || answer.value.project.spaceId === spaceId)
      return children(answer.value, <FolderKanban />)
  }
  const missing = answer.state === 'ready'
  const listed =
    projects.state === 'ready'
      ? projects.value.find(
          (project) =>
            project.id === projectId &&
            (spaceId === undefined || project.spaceId === spaceId),
        )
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
  spaceId: string | undefined
  projectId: string
  // What a person can do in the project.
  actions: (workspace: Workspace<Type>) => ReactNode
}) {
  const t = useMessages()
  return (
    <ProjectGate places={places} spaceId={spaceId} projectId={projectId}>
      {(workspace, mark) => (
        <PlacePage
          places={places}
          title={workspace.project.name}
          kind={t('project')}
          mark={mark}
          actions={actions(workspace)}
          answer={{ state: 'ready', value: workspace }}
        >
          {(value) => <Modules places={places} workspace={value} />}
        </PlacePage>
      )}
    </ProjectGate>
  )
}
