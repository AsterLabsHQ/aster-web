import { useMessages } from '@aster/i18n'
import { EmptyState, Spinner, Stack } from '@aster/ui'
import { useEffect, useState } from 'react'
import { loadedView, loadView } from './lazy-views'
import type { WorkItemView } from './types'
import type { ViewProps } from './view-props'

// Give it the view as its key. A failed import can be tried again.
export function ViewLoader({
  view,
  context,
}: ViewProps & { view: WorkItemView }) {
  const t = useMessages()
  const [shown, setShown] = useState(() => ({ View: loadedView(view) }))
  const [failed, setFailed] = useState(false)
  const { View } = shown
  const waiting = View === undefined && !failed
  useEffect(() => {
    if (!waiting) return
    let gone = false
    loadView(view).then(
      (next) => {
        if (!gone) setShown({ View: next })
      },
      () => {
        if (!gone) setFailed(true)
      },
    )
    return () => {
      gone = true
    }
  }, [view, waiting])
  if (View) return <View context={context} />
  if (!failed)
    return (
      <Stack className="items-center">
        <Spinner label={t('itemsLoading')} />
      </Stack>
    )
  return (
    <EmptyState
      level={2}
      icon="CircleAlert"
      title={t('itemsLoadFailed')}
      action={{
        label: t('drawerRetry'),
        onClick: () => {
          setFailed(false)
        },
      }}
    />
  )
}
