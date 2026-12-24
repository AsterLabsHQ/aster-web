import { useAnswer, useQueue, type Reading } from '@aster/platform'
import { useEffect, useEffectEvent, useState } from 'react'
import type { SearchApi, SearchResult } from './api'

const name = 'search'
const recentCount = 8

function readingOf(
  api: SearchApi,
  opening: number,
  query: string,
): Reading<SearchResult> {
  if (query === '')
    return {
      kind: 'detail',
      name: [name, opening, 'recent'],
      staleTime: 0,
      read: async (signal) => ({
        items: (await api.recent(signal)).slice(0, recentCount),
        projects: [],
        partial: false,
      }),
    }
  return {
    kind: 'detail',
    name: [name, opening, 'found', query],
    staleTime: 30_000,
    read: (signal) => api.find(query, signal),
  }
}
const same = (result: SearchResult) => result

// What matches the query, or what the member opened last while there is none. Each
// `opening` asks the server anew.
export function useSearch(api: SearchApi, opening: number, query: string) {
  const answer = useAnswer({
    ...readingOf(api, opening, query),
    select: same,
  })
  const [last, setLast] = useState<{ query: string; result: SearchResult }>()
  if (answer.state === 'ready' && answer.value !== last?.result)
    setLast({ query, result: answer.value })
  if (answer.state === 'failed' && last) setLast(undefined)
  return {
    // The result from before stays until the new one is here.
    shown: last,
    busy: answer.state === 'loading',
    onRetry: answer.state === 'failed' ? answer.onRetry : undefined,
  }
}

// Tells the server that the member opened an item, so that it is among the recent ones.
export function useVisit(
  api: SearchApi,
  item: { readonly projectId: string; readonly recordId: string } | undefined,
) {
  const enqueue = useQueue()
  const report = useEffectEvent((projectId: string, recordId: string) => {
    // Nobody waits for it, and nothing is lost without it.
    enqueue(() => api.visit({ projectId, recordId })).catch(() => undefined)
  })
  const { projectId, recordId } = item ?? {}
  useEffect(() => {
    if (projectId !== undefined && recordId !== undefined)
      report(projectId, recordId)
  }, [projectId, recordId])
}
