import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  empty,
  id,
  read,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

type FoundItem = Schemas['SearchItemFields']
const found = z.object({
  id,
  kind: z.enum(['work_item', 'view', 'chart', 'dashboard', 'project']),
  projectId: z.exactOptional(id),
  spaceId: id,
  title: z.string(),
  statusCategory: z.exactOptional(z.string()),
  matchedScopes: z.array(z.enum(['title', 'description', 'comment'])),
  // The ranges count code points of the text, the end excluded.
  snippet: z.object({
    text: z.string(),
    highlights: z.array(
      z.object({
        start: z.int().check(z.nonnegative()),
        end: z.int().check(z.positive()),
      }),
    ),
  }),
}) satisfies z.ZodMiniType<
  Pick<
    FoundItem,
    | 'id'
    | 'kind'
    | 'projectId'
    | 'spaceId'
    | 'title'
    | 'statusCategory'
    | 'matchedScopes'
    | 'snippet'
  >
>
const searchResult = z.object({
  groups: z.array(
    z.object({
      category: z.enum(['work_items', 'views', 'charts', 'projects']),
      items: z.array(found),
      nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
    }),
  ),
})
const recentItems = z.object({ items: z.array(found) })
const searchQuestion: z.ZodMiniType<
  Pick<
    Body<'globalSearch'>,
    | 'query'
    | 'categories'
    | 'projectIds'
    | 'typeIds'
    | 'matchScopes'
    | 'includeCompleted'
    | 'limit'
  >
> = z.strictObject({
  query: z.string().check(z.minLength(1), z.maxLength(200)),
  categories: z.array(z.enum(['work_items', 'projects'])),
  projectIds: z.exactOptional(z.array(id)),
  typeIds: z.exactOptional(z.array(id)),
  matchScopes: z.exactOptional(z.array(z.enum(['title']))),
  includeCompleted: z.boolean(),
  limit: z.int().check(z.gte(1), z.lte(100)),
})
const visited: z.ZodMiniType<Body<'recordRecentSearchItem'>> = z.strictObject({
  kind: z.literal('work_item'),
  projectId: id,
  id: recordId,
})

const registry: Registry = [
  // It only reads, but the question is too long for an address.
  ['globalSearch', send('POST', '/open/v1/search', searchQuestion)],
  ['listRecentSearchItems', read('/open/v1/me/recent-items')],
  [
    'recordRecentSearchItem',
    { ...send('POST', '/open/v1/me/recent-items', visited), ...empty },
  ],
]

export function connectSearch(token: Token) {
  const request = createTransport(registry, token)
  return {
    search: async (
      body: z.input<typeof searchQuestion>,
      signal: Cancellation,
    ) => {
      const { value } = await request('globalSearch', { body, signal })
      return searchResult.parse(value).groups
    },
    listRecent: async (signal: Cancellation) => {
      const { value } = await request('listRecentSearchItems', { signal })
      return recentItems.parse(value).items
    },
    recordVisit: async (body: z.input<typeof visited>) => {
      await request('recordRecentSearchItem', { body })
    },
  }
}
