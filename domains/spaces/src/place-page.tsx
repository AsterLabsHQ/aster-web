import { useMessages } from '@aster/i18n/spaces'
import { useRefresh, type Answer } from '@aster/platform'
import { EmptyState, PageHeader, PlaceSkeleton } from '@aster/ui'
import { useLayoutEffect, type ReactNode } from 'react'
import type { Places } from './places'

export function ready<Value>(value: Value): Answer<Value> {
  return { state: 'ready', value }
}

// The frame of a page that shows one answer of the server.
export function PlacePage<Value>({
  places,
  title,
  kind,
  mark,
  actions,
  answer,
  children,
}: {
  places: Places
  // Without a title, its name is still on the way, or did not come.
  title: string | undefined
  kind: string
  mark?: ReactNode
  actions?: ReactNode
  answer: Answer<Value>
  children: (value: Value) => ReactNode
}) {
  const t = useMessages()
  const { onTitle, sidebarButton } = places
  const refresh = useRefresh()
  const shown =
    title ?? (answer.state === 'loading' ? t('placesLoading') : kind)
  useLayoutEffect(() => {
    onTitle(shown)
  }, [onTitle, shown])
  function content() {
    if (answer.state === 'loading')
      return <PlaceSkeleton label={t('placesLoading')} />
    if (answer.state === 'failed')
      return (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('placesFailed')}
          description={t('invitationFailedDetail')}
          action={{
            label: t('drawerRetry'),
            // Also what led here, such as rights that are gone.
            onClick: () => {
              void refresh()
            },
          }}
        />
      )
    return children(answer.value)
  }
  return (
    <>
      <PageHeader
        title={shown}
        mark={mark}
        actions={actions}
        sidebarButton={sidebarButton}
      />
      {content()}
    </>
  )
}

// It does not exist, or this person cannot see it. The server does not say which.
export function Missing({ places }: { places: Places }) {
  const t = useMessages()
  return (
    <EmptyState
      level={2}
      icon="CircleHelp"
      title={t('placeGone')}
      description={t('placeGoneDetail')}
      action={{ label: t('shellAll'), onClick: places.links.spaces.onFollow }}
    />
  )
}
