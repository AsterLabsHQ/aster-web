import { useAnswer } from '@aster/platform'
import type { FoundItems, LinksApi } from './api'

const nothing: FoundItems = { items: [], partial: false }
const same = (found: FoundItems) => found

// Items of one type whose title has the text in it.
export function useFoundItems(
  api: LinksApi,
  projectId: string,
  typeId: string,
  text: string,
) {
  const answer = useAnswer({
    kind: 'detail',
    name: ['link-search', projectId, typeId, text],
    staleTime: 30_000,
    // The server searches for nothing without a text.
    read: (signal) =>
      text === ''
        ? Promise.resolve(nothing)
        : api.find(projectId, typeId, text, signal),
    select: same,
  })
  if (answer.state === 'ready')
    return { found: answer.value, phase: 'ready' as const }
  return {
    found: nothing,
    phase:
      answer.state === 'failed' ? ('failed' as const) : ('searching' as const),
  }
}
