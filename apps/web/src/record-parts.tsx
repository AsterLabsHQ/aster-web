import { useMessages } from '@aster/i18n'
import type { Places, Workspace } from '@aster/spaces'
import { FlowSkeleton, PlaceSkeleton } from '@aster/ui'
import type { RecordDetail, RecordType } from '@aster/work-items'
import type { Api } from './composition'
import { later } from './later'

const bringLinks = async () => (await import('./links')).LinksPart
const LaterLinks = later(bringLinks)
const bringNodes = async () => (await import('./nodes')).NodesPart
const LaterNodes = later(bringNodes)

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
      <LaterNodes waiting={<FlowSkeleton label={t('placesLoading')} />}>
        {(NodesPart) => (
          <NodesPart
            server={api.server}
            place={{ projectId: workspace.project.id, recordId }}
            detail={detail}
            type={type}
            readOnly={workspace.role === 'viewer'}
            me={me}
          />
        )}
      </LaterNodes>
    ),
    tabsOf: (typeId: string) => [
      {
        id: 'links',
        label: t('linksTab'),
        content: (
          <LaterLinks waiting={<PlaceSkeleton label={t('placesLoading')} />}>
            {(LinksPart) => (
              <LinksPart
                places={places}
                server={api.server}
                workspace={workspace}
                recordId={recordId}
                typeId={typeId}
              />
            )}
          </LaterLinks>
        ),
      },
    ],
  })
}
