import { useMessages } from '@aster/i18n/panoramas'
import { useDeferred, type Answer, type Deferred } from '@aster/platform'
import { EmptyState, PlaceSkeleton } from '@aster/ui'
import { Suspense, type ReactNode } from 'react'
import { commands } from './context'

export function Loading({
  answer,
}: {
  answer: Exclude<Answer<unknown>, { state: 'ready' }>
}) {
  const t = useMessages()
  if (answer.state === 'loading')
    return <PlaceSkeleton label={t('placesLoading')} />
  return (
    <EmptyState
      level={2}
      icon={commands.alert}
      title={t('placesFailed')}
      description={t('invitationFailedDetail')}
      action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
    />
  )
}
export function Later<Part>({
  part,
  children,
}: {
  part: Deferred<Part>
  children: (part: Part) => ReactNode
}) {
  const t = useMessages()
  const answer = useDeferred(part)
  return answer.state === 'ready' ? (
    <Suspense fallback={<PlaceSkeleton label={t('placesLoading')} />}>
      {children(answer.value)}
    </Suspense>
  ) : (
    <Loading answer={answer} />
  )
}
