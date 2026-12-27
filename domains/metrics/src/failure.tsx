import { useMessages } from '@aster/i18n/metrics'
import { EmptyState, PlaceSkeleton } from '@aster/ui'

export function Waiting({ retry }: { retry?: (() => void) | undefined }) {
  const t = useMessages()
  return retry ? (
    <EmptyState
      alert
      level={2}
      title={t('placesFailed')}
      icon="CircleAlert"
      action={{ label: t('drawerRetry'), onClick: retry }}
    />
  ) : (
    <PlaceSkeleton label={t('placesLoading')} />
  )
}
