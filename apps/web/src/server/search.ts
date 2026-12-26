import type { FoundItem, SearchApi } from '@aster/search'
import { connectSearch } from '@aster/transport/search'
import type { Server } from './guard'

type Hit = Awaited<
  ReturnType<ReturnType<typeof connectSearch>['listRecent']>
>[number]
function toFound({ id, spaceId, title, matchedScopes, snippet }: Hit) {
  const [scope] = matchedScopes
  return {
    id,
    spaceId,
    title,
    ...(scope !== undefined && {
      match: {
        place: scope === 'title' ? ('title' as const) : ('body' as const),
        text: snippet.text,
        ranges: snippet.highlights,
      },
    }),
  }
}
function toItems(hits: readonly Hit[]): FoundItem[] {
  return hits.flatMap((hit) =>
    hit.kind === 'work_item' && hit.projectId !== undefined
      ? {
          ...toFound(hit),
          ...(hit.displayCode !== undefined && {
            displayCode: hit.displayCode,
          }),
          projectId: hit.projectId,
          done: hit.statusCategory === 'done',
        }
      : [],
  )
}
export function openSearch({ token, guard }: Server): SearchApi {
  const api = connectSearch(token)
  return {
    find: async (query, signal) => {
      const groups = await guard(
        api.search(
          {
            query,
            // Only what has a page to go to.
            categories: ['work_items', 'projects'],
            includeCompleted: true,
            limit: 10,
          },
          signal,
        ),
      )
      const of = (category: 'work_items' | 'projects') =>
        groups.find((group) => group.category === category)?.items ?? []
      return {
        items: toItems(of('work_items')),
        projects: of('projects')
          .filter((hit) => hit.kind === 'project')
          .map(toFound),
        partial: groups.some(({ nextCursor }) => nextCursor !== undefined),
      }
    },
    recent: async (signal) => toItems(await guard(api.listRecent(signal))),
    visit: ({ projectId, recordId }) =>
      guard(api.recordVisit({ kind: 'work_item', projectId, id: recordId })),
  }
}
