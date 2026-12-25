import { useMessages } from '@aster/i18n/web'
import { reload } from '@aster/platform/browser'
import { EmptyState, PageHeader, PlaceSkeleton } from '@aster/ui'
import { useState, type ReactNode } from 'react'
import { errorMessage } from './policy'
import { useFrame } from './surroundings'
import { usePageTitle } from './title'

// A page while it loads.
export function PlaceLoading() {
  const {
    places: { sidebarButton },
  } = useFrame()
  const title = usePageTitle('placesLoading')
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      <PlaceSkeleton label={title} />
    </>
  )
}

// A page that fails leaves the frame around it.
export function PageFailure({ error }: { error: unknown }): ReactNode {
  const {
    places: { sidebarButton },
  } = useFrame()
  const t = useMessages()
  const message = errorMessage(error)
  const title = usePageTitle('placesFailed')
  const [focus] = useState({})
  return (
    <>
      <PageHeader title={title} sidebarButton={sidebarButton} />
      <EmptyState
        level={2}
        icon="CircleAlert"
        alert
        title={t(message)}
        action={
          message === 'badLink'
            ? undefined
            : { label: t('reload'), onClick: reload, focusRequest: focus }
        }
      />
    </>
  )
}
