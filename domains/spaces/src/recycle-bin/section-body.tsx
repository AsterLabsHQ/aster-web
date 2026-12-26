import { useMessages } from '@aster/i18n/spaces'
import { EmptyState, PlaceSkeleton } from '@aster/ui'
import type { ReactNode } from 'react'

export function SectionBody({
  state,
  stale = false,
  failure,
  onRetry,
  children,
}: {
  readonly failure: string
  readonly state: 'loading' | 'failed' | 'ready'
  readonly stale?: boolean
  readonly onRetry?: (() => void) | undefined
  readonly children: ReactNode
}) {
  const t = useMessages()
  if (state === 'loading') return <PlaceSkeleton label={t('placesLoading')} />
  if (state === 'failed' || stale)
    return (
      <EmptyState
        level={2}
        icon="CircleAlert"
        title={failure}
        description={t('invitationFailedDetail')}
        action={
          onRetry ? { label: t('drawerRetry'), onClick: onRetry } : undefined
        }
      />
    )
  return children
}
