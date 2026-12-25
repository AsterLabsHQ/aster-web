import { useMessages } from '@aster/i18n/project-settings'
import { defer, useDeferred } from '@aster/platform'
import { EmptyState, PlaceSkeleton } from '@aster/ui'
import type { ComponentType } from 'react'
import type { SectionProps } from './section-props'

// A section that loads when somebody opens it, so another one adds nothing to the page.
export function laterSection(
  bring: () => Promise<ComponentType<SectionProps>>,
): ComponentType<SectionProps> {
  const deferred = defer(bring)
  return function LaterSection({ api, projectId, settings, save, restore }) {
    const t = useMessages()
    const answer = useDeferred(deferred)
    switch (answer.state) {
      case 'ready': {
        const { value: Content } = answer
        return (
          <Content
            api={api}
            projectId={projectId}
            settings={settings}
            save={save}
            restore={restore}
          />
        )
      }
      case 'loading':
        return <PlaceSkeleton label={t('placesLoading')} />
      case 'failed':
        return (
          <EmptyState
            level={2}
            icon="CircleAlert"
            title={t('placesFailed')}
            description={t('invitationFailedDetail')}
            action={{ label: t('drawerRetry'), onClick: answer.onRetry }}
          />
        )
    }
  }
}
