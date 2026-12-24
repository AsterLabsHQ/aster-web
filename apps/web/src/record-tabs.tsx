import { useMessages } from '@aster/i18n'
import type { Places, Workspace } from '@aster/spaces'
import { PlaceSkeleton } from '@aster/ui'
import { Suspense } from 'react'
import type { Api } from './composition'
import { part } from './part'

const bring = async () => (await import('./links')).LinksPart
function linksPart() {
  return part(bring, () => {
    LinksPart = linksPart()
  })
}
let LinksPart = linksPart()

// The tabs of an item that load when somebody opens them.
export function useRecordTabs(places: Places, api: Api, recordId: string) {
  const t = useMessages()
  return (workspace: Workspace) => (typeId: string) => [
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
  ]
}
