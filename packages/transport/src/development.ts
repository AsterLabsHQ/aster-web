import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  moment,
  read,
  recordId,
  remove,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'
import type { RecordParams } from './record-snapshot'

const kind = z.enum(['branch', 'commit', 'pull_request'])
const state = z.enum(['draft', 'open', 'merged', 'closed'])

const developmentLink: z.ZodMiniType<
  Pick<
    Schemas['DevelopmentLink'],
    'id' | 'kind' | 'url' | 'title' | 'state' | 'updatedAt'
  >
> = z.object({
  id: z.uuid(),
  kind,
  url: z.url({ protocol: /^https?$/ }),
  title: z.string(),
  state: z.exactOptional(state),
  updatedAt: moment,
})
const list = z.object({ items: z.array(developmentLink) })
const reported = z.object({
  rejections: z.array(z.object({ code: z.string() })),
})

const link: z.ZodMiniType<Body<'reportDevelopmentLink'>> = z.strictObject({
  kind,
  url: z.string().check(z.minLength(1), z.maxLength(2048)),
  title: z.string().check(z.minLength(1), z.maxLength(300)),
  state: z.exactOptional(state),
  recordIds: z.array(recordId).check(z.minLength(1), z.maxLength(20)),
})

const links =
  '/open/v1/projects/{projectId}/records/{recordId}/development-links'
const registry: Registry = [
  ['listDevelopmentLinks', read(links)],
  [
    'reportDevelopmentLink',
    send(
      'POST',
      '/open/v1/projects/{projectId}/development-links:report',
      link,
    ),
  ],
  ['deleteDevelopmentLink', remove(links + '/{linkId}')],
]

export function connectDevelopment(token: Token) {
  const request = createTransport(registry, token)
  return {
    listDevelopmentLinks: async (
      { projectId, recordId }: RecordParams,
      signal: Cancellation,
    ) => {
      const { value } = await request('listDevelopmentLinks', {
        params: { projectId, recordId },
        signal,
      })
      return list.parse(value).items
    },
    // The code of the reason when the item does not get the link.
    addDevelopmentLink: async (
      { projectId, recordId }: RecordParams,
      one: Omit<Body<'reportDevelopmentLink'>, 'recordIds' | 'displayCodes'>,
    ) => {
      const { value } = await request('reportDevelopmentLink', {
        params: { projectId },
        body: { ...one, recordIds: [recordId] },
      })
      return reported.parse(value).rejections[0]?.code
    },
    removeDevelopmentLink: async (
      { projectId, recordId }: RecordParams,
      linkId: string,
    ) => {
      await request('deleteDevelopmentLink', {
        params: { projectId, recordId, linkId },
      })
    },
  }
}
