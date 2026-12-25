import { useMessages } from '@aster/i18n/work-items'
import { useDeferred } from '@aster/platform'
import { EmptyState, Spinner, Stack } from '@aster/ui'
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
  const answer = useDeferred(part)
  switch (answer.state) {
    case 'ready': {
      const { value: View } = answer
      return <View context={context} />
    }
    case 'loading':
      return (
        <Stack className="items-center">
          <Spinner label={t('itemsLoading')} />
        </Stack>
      )
    case 'failed':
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
