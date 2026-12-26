import { useMessages } from '@aster/i18n/project-settings'
import { useDeferred, type Deferred } from '@aster/platform'
import { EmptyState, PlaceSkeleton } from '@aster/ui'
import type { ReactNode } from 'react'

// A part of the page that loads when somebody opens it.
export function Later<Part>({
  deferred,
  children,
}: {
  readonly deferred: Deferred<Part>
  readonly children: (part: Part) => ReactNode
}) {
  const t = useMessages()
  const answer = useDeferred(deferred)
  switch (answer.state) {
    case 'ready':
      return children(answer.value)
    case 'loading':
      return <PlaceSkeleton label={t('placesLoading')} />
    case 'failed':
      return (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('placesFailed')}
          description={t('invitationFailedDetail')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      )
  }
}
