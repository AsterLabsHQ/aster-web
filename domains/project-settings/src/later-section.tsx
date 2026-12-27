import { defer } from '@aster/platform'
import type { ComponentType } from 'react'
import { Later } from './later'
import type { SectionProps } from './section-props'

// A section that loads when somebody opens it, so another one adds nothing to the page.
export function laterSection(
  bring: () => Promise<ComponentType<SectionProps>>,
): ComponentType<SectionProps> {
  const deferred = defer(bring)
  return function LaterSection({
    api,
    automation,
    projectId,
    settings,
    save,
    restore,
  }) {
    return (
      <Later deferred={deferred}>
        {(Content) => (
          <Content
            api={api}
            automation={automation}
            projectId={projectId}
            settings={settings}
            save={save}
            restore={restore}
          />
        )}
      </Later>
    )
  }
}
