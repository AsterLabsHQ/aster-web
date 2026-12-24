import { useMessages } from '@aster/i18n'
import type { Places, Workspace } from '@aster/spaces'
import { FlowSkeleton, PlaceSkeleton } from '@aster/ui'
import type { RecordDetail, RecordType } from '@aster/work-items'
import { Suspense } from 'react'
import type { Api } from './composition'
import { part } from './part'

const bringLinks = async () => (await import('./links')).LinksPart
function linksPart() {
  return part(bringLinks, () => {
    LinksPart = linksPart()
  })
}
let LinksPart = linksPart()

const bringNodes = async () => (await import('./nodes')).NodesPart
function nodesPart() {
  return part(bringNodes, () => {
    NodesPart = nodesPart()
  })
}
let NodesPart = nodesPart()

const bringWorkTime = async () => (await import('./work-time')).WorkTimePart
function workTimePart() {
  return part(bringWorkTime, () => {
    WorkTimePart = workTimePart()
  })
}
let WorkTimePart = workTimePart()

// Some types keep no work time, or only that of their nodes.
function logsTime({ workTimeTracking = 'all' }: Workspace['types'][number]) {
  return workTimeTracking === 'all' || workTimeTracking === 'work_item'
}

// The parts of an item that load only when it has them, or when somebody opens them.
export function useRecordParts(
  places: Places,
  api: Api,
  me: string,
  recordId: string,
) {
  const t = useMessages()
  return (workspace: Workspace) => ({
    flowOf: (detail: RecordDetail, type: RecordType) => (
      <Suspense fallback={<FlowSkeleton label={t('placesLoading')} />}>
        <NodesPart
          server={api.server}
          place={{ projectId: workspace.project.id, recordId }}
          detail={detail}
          type={type}
          readOnly={workspace.role === 'viewer'}
          me={me}
        />
      </Suspense>
    ),
    tabsOf: (typeId: string) => [
      {
        id: 'links',
        label: t('linksTab'),
        content: (
          <Suspense fallback={<PlaceSkeleton label={t('placesLoading')} />}>
            <LinksPart
              places={places}
              server={api.server}
              workspace={workspace}
              recordId={recordId}
              typeId={typeId}
            />
          </Suspense>
        ),
      },
      ...workspace.types
        .filter((type) => type.id === typeId && logsTime(type))
        .map(({ teamWorkTime = false }) => ({
          id: 'time',
          label: t('workTimeTab'),
          content: (
            <Suspense fallback={<PlaceSkeleton label={t('placesLoading')} />}>
              <WorkTimePart
                server={api.server}
                place={{ projectId: workspace.project.id, recordId }}
                me={me}
                readOnly={workspace.role === 'viewer'}
                teamSummary={teamWorkTime}
              />
            </Suspense>
          ),
        })),
    ],
  })
}
