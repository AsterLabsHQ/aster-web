import { useMessages } from '@aster/i18n/work-items'
import { EmptyState, Spinner, Stack } from '@aster/ui'
import { useEffect, useState } from 'react'
import type { Part } from './part'

// Another part needs another key. A failed import can be tried again.
export function PartLoader<Context>({
  part,
  context,
}: {
  part: Part<Context>
  context: Context
}) {
  const t = useMessages()
  const [shown, setShown] = useState(() => ({ View: part.loaded() }))
  const [failed, setFailed] = useState(false)
  const { View } = shown
  const waiting = View === undefined && !failed
  useEffect(() => {
    if (!waiting) return
    let gone = false
    part.load().then(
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
  }, [part, waiting])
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
