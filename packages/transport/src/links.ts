import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  read,
  recordId,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const link: z.ZodMiniType<Body<'createLink'>> = z.strictObject({
  relationId: id,
  sourceId: recordId,
  targetId: recordId,
})
// The answer holds more of the other item than the app reads.
const linkItem: z.ZodMiniType<
  Pick<
    Schemas['RecordLinkItem'],
    'relationId' | 'sourceId' | 'targetId' | 'direction'
  > & {
    record: Pick<Schemas['RecordLinkItem']['record'], 'id' | 'typeId' | 'title'>
  }
> = z.object({
  relationId: id,
  sourceId: recordId,
  targetId: recordId,
  direction: z.enum(['outbound', 'inbound']),
  record: z.object({ id: recordId, typeId: id, title: z.string() }),
})
const linkPage = z.object({
  items: z.array(linkItem),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
})

const links = '/open/v1/projects/{projectId}/links'
const registry: Registry = [
  [
    'listRecordLinks',
    {
      ...read('/open/v1/projects/{projectId}/records/{recordId}/links'),
      query: ['cursor', 'limit'],
    },
  ],
  ['createLink', { ...send('POST', links, link), statuses: [201] }],
  ['deleteLink', remove(links + '/{relationId}/{sourceId}/{targetId}')],
]

export function connectLinks(token: Token) {
  const request = createTransport(registry, token)
  return {
    listLinks: async (
      params: { projectId: string; recordId: string },
      cursor: string | undefined,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordLinks', {
        params,
        query: { limit: '50', ...(cursor !== undefined && { cursor }) },
        signal,
      })
      return linkPage.parse(value)
    },
    createLink: async (projectId: string, body: Body<'createLink'>) => {
      await request('createLink', { params: { projectId }, body })
    },
    deleteLink: async (projectId: string, one: Body<'createLink'>) => {
      await request('deleteLink', { params: { projectId, ...one } })
    },
  }
}
