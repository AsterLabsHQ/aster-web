import { useMessages } from '@aster/i18n/work-items'
import { useDeferred } from '@aster/platform'
import { EmptyState, Spinner, Stack } from '@aster/ui'
import { useEffect, useEffectEvent } from 'react'
import type { Part } from './part'

// Another part needs another key. A failed import can be tried again.
export function PartLoader<Context>({
  part,
  context,
  onLoadFailed,
}: {
  part: Part<Context>
  context: Context
  // If the opener owns progress, return a loading failure there too.
  onLoadFailed?: ((message: string) => void) | undefined
}) {
  const t = useMessages()
  const answer = useDeferred(part)
  const report = useEffectEvent(() => onLoadFailed?.(t('itemsLoadFailed')))
  useEffect(() => {
    if (answer.state === 'failed') report()
  }, [answer.state])
  switch (answer.state) {
    case 'ready': {
      const { value: View } = answer
      return <View context={context} />
    }
    case 'loading':
      if (onLoadFailed) return null
      return (
        <Stack className="items-center">
          <Spinner label={t('itemsLoading')} />
        </Stack>
      )
    case 'failed':
      if (onLoadFailed) return null
      return (
        <EmptyState
          level={2}
          icon="CircleAlert"
          title={t('itemsLoadFailed')}
          action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
        />
      )
  }
}
