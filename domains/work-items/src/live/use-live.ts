import { useWatches } from '@aster/platform'
import { useEffect, useEffectEvent } from 'react'
import type { ChangesApi } from './api'
import { createFeed, type News } from './feed'

// Keeps what a page shows of a project current. Every page of the project shares the
// questions to the server.
export function useLive(
  { changes }: ChangesApi,
  projectId: string,
  // The items on the page at this moment.
  ids: () => readonly string[],
  onNews: (news: News) => void,
) {
  const join = useWatches()
  const shown = useEffectEvent(ids)
  const tell = useEffectEvent(onNews)
  useEffect(
    () =>
      join(
        'changes/' + projectId,
        {
          ids: () => shown(),
          onNews: (news: News) => {
            tell(news)
          },
        },
        () =>
          createFeed((question, signal) =>
            changes(projectId, question, signal),
          ),
      ),
    [changes, join, projectId],
  )
}
