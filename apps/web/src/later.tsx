import { useMessages } from '@aster/i18n/web'
import { defer, useDeferred } from '@aster/platform'
import { EmptyState } from '@aster/ui'
import { Suspense, type ReactNode } from 'react'

type LaterProps<Part> = {
  waiting: ReactNode
  children: (part: Part) => ReactNode
}

// Something inside a page that loads when somebody needs it. When it does not load, the
// page around it stays, with everything that somebody wrote.
export function later<Part>(bring: () => Promise<Part>) {
  const deferred = defer(bring)
  return function Later({ waiting, children }: LaterProps<Part>) {
    const t = useMessages()
    const answer = useDeferred(deferred)
    switch (answer.state) {
      case 'ready':
        // Its texts can still be on their way. Only this place waits for them.
        return <Suspense fallback={waiting}>{children(answer.value)}</Suspense>
      case 'loading':
        return waiting
      case 'failed':
        return (
          <EmptyState
            icon="CircleAlert"
            alert
            title={t('partFailed')}
            description={t('invitationFailedDetail')}
            action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
          />
        )
    }
  }
}
