import { useMessages } from '@aster/i18n/web'
import { useAllProjects, useSpaces } from '@aster/spaces'
import { FlowSkeleton, PlaceSkeleton } from '@aster/ui'
import type { RecordDetail, RecordType, RecordProject } from '@aster/work-items'
import type { ComponentType, ReactNode } from 'react'
import { creationTypes } from './creation'
import { later } from './later'
import { useFrame, type OpenedRecord, type Project } from './surroundings'

const LaterNodes = later(async () => (await import('./nodes')).NodesPart)

type Tab = {
  readonly id: string
  readonly text: (t: ReturnType<typeof useMessages>) => string
  // Without it, every item has the tab.
  readonly shown?: (type: OpenedRecord['type']) => boolean
  readonly Content: ComponentType<{ item: OpenedRecord }>
}

// Loads what a tab shows when somebody opens it.
function tabPart(
  bring: () => Promise<ComponentType<{ item: OpenedRecord }>>,
): Tab['Content'] {
  const Later = later(bring)
  return function TabPart({ item }): ReactNode {
    const t = useMessages()
    return (
      <Later waiting={<PlaceSkeleton label={t('placesLoading')} />}>
        {(Loaded) => <Loaded item={item} />}
      </Later>
    )
  }
}

// The tabs of an item beside its comments and activity, in their order.
const tabs: readonly Tab[] = [
  {
    id: 'sprint',
    text: (t) => t('sprintTab'),
    shown: ({ isSprint = false }) => isSprint,
    Content: tabPart(async () => (await import('./sprint')).SprintPart),
  },
  {
    id: 'links',
    text: (t) => t('linksTab'),
    Content: tabPart(async () => (await import('./links')).LinksPart),
  },
  {
    id: 'development',
    text: (t) => t('developmentTab'),
    Content: tabPart(
      async () => (await import('./development')).DevelopmentPart,
    ),
  },
  {
    id: 'time',
    text: (t) => t('workTimeTab'),
    // Some types keep no work time, or only that of their nodes.
    shown: ({ workTimeTracking = 'all' }) =>
      workTimeTracking === 'all' || workTimeTracking === 'work_item',
    Content: tabPart(async () => (await import('./work-time')).WorkTimePart),
  },
]

// The parts of an item that load only when it has them, or when somebody opens them.
export function useRecordParts(recordId: string) {
  const t = useMessages()
  const { api, me, places } = useFrame()
  const projects = useAllProjects(places.api)
  const spaces = useSpaces(places.api)
  const linkTo: RecordProject['commands']['linkTo'] = ({
    projectId,
    recordId: id,
  }) => {
    const project =
      projects.state === 'ready'
        ? projects.value.find((one) => one.id === projectId)
        : undefined
    return project && places.links.record(project.spaceId, projectId, id)
  }
  return (
    workspace: Project,
  ): Pick<RecordProject, 'commands' | 'tabsOf' | 'flowOf'> => ({
    commands: {
      me,
      projects,
      spaces,
      linkTo,
      types: workspace.types
        .filter((type) => type.disabled !== true)
        .map((type) => ({
          ...type,
          icon: workspace.modules.find((entry) => entry.typeId === type.id)
            ?.icon,
        })),
      relations: workspace.relations,
      canCreate: (typeId: string) =>
        creationTypes(workspace).some((type) => type.id === typeId),
      onOpenItem: (id: string) => {
        places.links
          .record(workspace.project.spaceId, workspace.project.id, id)
          .onFollow()
      },
    },
    flowOf: (detail: RecordDetail, type: RecordType, readOnly: boolean) => (
      <LaterNodes waiting={<FlowSkeleton label={t('placesLoading')} />}>
        {(NodesPart) => (
          <NodesPart
            server={api.server}
            place={{ projectId: workspace.project.id, recordId }}
            detail={detail}
            type={type}
            readOnly={readOnly}
            me={me}
          />
        )}
      </LaterNodes>
    ),
    tabsOf: (typeId: string, readOnly: boolean) =>
      workspace.types
        .filter(({ id }) => id === typeId)
        .flatMap((type) =>
          tabs
            .filter(({ shown }) => !shown || shown(type))
            .map(({ id, text, Content }) => ({
              id,
              label: text(t),
              content: (
                <Content
                  key={Number(readOnly)}
                  item={{ workspace, type, recordId, readOnly }}
                />
              ),
            })),
        ),
  })
}
