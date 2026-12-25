import { useMessages } from '@aster/i18n/web'
import { EmptyState } from '@aster/ui'
import { useEffect, useState, type ReactNode } from 'react'

type LaterProps<Part> = {
  waiting: ReactNode
  children: (part: Part) => ReactNode
}

// Something inside a page that loads when somebody needs it. When it does not load, the
// page around it stays, with everything that somebody wrote.
export function later<Part>(bring: () => Promise<Part>) {
  // Spares the wait when it is shown again.
  let ready: { readonly part: Part } | undefined
  const load = async () => {
    ready = { part: await bring() }
    return ready
  }
  return function Later({ waiting, children }: LaterProps<Part>) {
    const t = useMessages()
    const [loaded, setLoaded] = useState(() => ready)
    const [attempt, setAttempt] = useState(1)
    const [failed, setFailed] = useState(0)
    useEffect(() => {
      let active = true
      load().then(
        (next) => {
          if (active) setLoaded(next)
        },
        () => {
          if (active) setFailed(attempt)
        },
      )
      return () => {
        active = false
      }
    }, [attempt])
    if (loaded) return children(loaded.part)
    if (failed < attempt) return waiting
    return (
      <EmptyState
        icon="CircleAlert"
        alert
        title={t('partFailed')}
        description={t('invitationFailedDetail')}
        action={{
          label: t('drawerRetry'),
          onClick: () => {
            setAttempt(attempt + 1)
          },
        }}
      />
    )
  }
}
