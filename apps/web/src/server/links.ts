import { HttpError } from '@aster/transport'
import { connectLinks } from '@aster/transport/links'
import { connectSearch } from '@aster/transport/search'
import type { LinkRefusal, LinksApi } from '@aster/work-items/links'
import { settle, type Server } from './guard'

const reasons = new Map<string, LinkRefusal>([
  ['record_link_capacity_forbidden', 'adminOnly'],
  ['record_hierarchy_write_forbidden', 'adminOnly'],
  ['relation_limit', 'limit'],
  ['record_hierarchy_parent_exists', 'hasParent'],
  ['record_hierarchy_cycle', 'cycle'],
  ['record_hierarchy_too_deep', 'tooDeep'],
  ['record_link_archived', 'archived'],
  ['invalid_link_category', 'category'],
])
function linkRefusal(error: unknown): LinkRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  const reason = reasons.get(error.code)
  if (reason !== undefined) return reason
  if (error.status === 403) return 'forbidden'
  return error.status === 404 ? 'gone' : 'failed'
}

export function openLinks({ token, guard }: Server): LinksApi {
  const api = connectLinks(token)
  const { search } = connectSearch(token)
  const settled = settle(guard, linkRefusal)
  return {
    list: (place, cursor, signal) =>
      guard(api.listLinks(place, cursor, signal)),
    add: (projectId, link) =>
      settled(api.createLink(projectId, link).then(() => undefined)),
    remove: (projectId, link) =>
      settled(api.deleteLink(projectId, link).then(() => undefined)),
    find: async (projectId, typeId, query, signal) => {
      const groups = await guard(
        search(
          {
            query,
            categories: ['work_items'],
            projectIds: [projectId],
            typeIds: [typeId],
            matchScopes: ['title'],
            includeCompleted: true,
            limit: 20,
          },
          signal,
        ),
      )
      return {
        items: groups.flatMap(({ items }) =>
          items
            .filter((hit) => hit.kind === 'work_item')
            .map(({ id, title }) => ({ id, title })),
        ),
        partial: groups.some(({ nextCursor }) => nextCursor !== undefined),
      }
    },
  }
}
