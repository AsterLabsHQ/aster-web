import { useMessages } from '@aster/i18n'
import type { Places, Workspace } from '@aster/spaces'
import { PlaceSkeleton } from '@aster/ui'
import type { Api } from './composition'
import { later } from './later'

const bringLinks = async () => (await import('./links')).LinksPart
const LaterLinks = later(bringLinks)

// The tabs of an item that load when somebody opens them.
export function useRecordTabs(places: Places, api: Api, recordId: string) {
  const t = useMessages()
  return (workspace: Workspace) => (typeId: string) => [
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
  ]
}
