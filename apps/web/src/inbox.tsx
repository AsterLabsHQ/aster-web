import { InboxPage } from '@aster/inbox'
import { useAllProjects, useSpaces } from '@aster/spaces'
import { Suspense, useEffect, useState } from 'react'
import { part } from './part'
import { openInbox } from './server/inbox'
import type { Surroundings } from './work'

// The messages need no reader of Markdown, so the item loads by itself.
const bring = async () => (await import('./work')).WorkDrawer
function workPart() {
  return part(bring, () => {
    WorkDrawer = workPart()
  })
}
let WorkDrawer = workPart()

export function InboxRoute({ places, api, me }: Surroundings) {
  useEffect(() => {
    // It is there before somebody opens an item. Opening one says when it failed.
    bring().catch(() => undefined)
  }, [])
  const [inbox] = useState(() => openInbox(api.server, api.unread))
  const spaces = useSpaces(places.api)
  const projects = useAllProjects(places.api)
  function projectOf(projectId: string) {
    return projects.state === 'ready'
      ? projects.value.find(({ id }) => id === projectId)
      : undefined
  }
  return (
    <InboxPage
      api={inbox}
      onTitle={places.onTitle}
      names={{
        project: (projectId) => projectOf(projectId)?.name,
        space: (spaceId) =>
          spaces.state === 'ready'
            ? spaces.value.find(({ id }) => id === spaceId)?.name
            : undefined,
      }}
      onRetryNames={projects.state === 'failed' ? projects.onRetry : undefined}
      linkTo={({ projectId, recordId }) => {
        const project = projectOf(projectId)
        return (
          project && places.links.record(project.spaceId, projectId, recordId)
        )
      }}
      renderItem={(opened) => (
        <Suspense fallback={null}>
          <WorkDrawer places={places} api={api} me={me} opened={opened} />
        </Suspense>
      )}
    />
  )
}
