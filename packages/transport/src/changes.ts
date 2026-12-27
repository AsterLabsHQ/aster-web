import * as z from 'zod/mini'
import { recordRevision } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  positiveRevision,
  recordId,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const cursor = z.string().check(z.minLength(1))
const question: z.ZodMiniType<Body<'listRecordChanges'>> = z.strictObject({
  cursor: z.exactOptional(cursor),
  recordIds: z.exactOptional(z.array(recordId).check(z.maxLength(500))),
})
const page: z.ZodMiniType<Schemas['RecordChangePage']> = z.strictObject({
  cursor,
  hasMore: z.boolean(),
  configRevision: positiveRevision,
  items: z.array(z.strictObject({ id: recordId, revision: recordRevision })),
  unavailableIds: z.array(recordId),
})

const registry: Registry = [
  [
    'listRecordChanges',
    send('POST', '/open/v1/projects/{projectId}/records:changes', question),
  ],
]

export function connectChanges(token: Token) {
  const request = createTransport(registry, token)
  return {
    listRecordChanges: async (
      projectId: string,
      body: Body<'listRecordChanges'>,
      signal: Cancellation,
    ) => {
      const { value } = await request('listRecordChanges', {
        params: { projectId },
        body,
        signal,
      })
      return page.parse(value)
    },
  }
}
