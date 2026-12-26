import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  read,
  recordId,
  type Query,
  type Registry,
  type Schemas,
} from './operations'

const cursorValue = z.string().check(z.minLength(1), z.maxLength(512))
const question = z.strictObject({
  sort: z.enum(['dueDate', 'project']),
  includeCompleted: z.boolean(),
  cursor: z.exactOptional(cursorValue),
}) satisfies z.ZodMiniType<
  Pick<Query<'listMyWork'>, 'sort' | 'includeCompleted' | 'cursor'>
>

type Page = Schemas['MyWorkPage']
type Item = Page['items'][number]
type Row = Pick<Item, 'typeName' | 'statusName' | 'dueDate'> & {
  project: Pick<Item['project'], 'id' | 'name' | 'spaceId'>
  record: Pick<Item['record'], 'id' | 'title' | 'displayCode'>
  statusCategory?: string
  statusColor?: string
  reasons: (Omit<Item['reasons'][number], 'kind'> & { kind: string })[]
}
const dueDate = z.exactOptional(z.iso.date())
const reason = z
  .strictObject({
    kind: displayKind,
    nodeId: z.exactOptional(id),
    nodeName: z.exactOptional(z.string().check(z.minLength(1))),
    dueDate,
  })
  .check(
    z.refine(
      ({ kind, nodeId, nodeName }) =>
        kind !== 'node' || (nodeId !== undefined && nodeName !== undefined),
    ),
  )
const item: z.ZodMiniType<Row> = z.object({
  project: z.object({ id, name: z.string(), spaceId: id }),
  record: z.object({
    id: recordId,
    title: z.string().check(z.minLength(1), z.maxLength(200)),
    displayCode: z.exactOptional(
      z.string().check(z.regex(/^[A-Z][A-Z0-9]{0,11}-[1-9][0-9]{0,18}$/)),
    ),
  }),
  typeName: z.string(),
  statusName: z.exactOptional(z.string()),
  statusCategory: z.exactOptional(displayKind),
  statusColor: z.exactOptional(displayKind),
  dueDate,
  reasons: z.array(reason).check(z.minLength(1)),
})
const page: z.ZodMiniType<
  Pick<Page, 'nextCursor' | 'dueDates'> & { items: Row[] }
> = z.object({
  items: z.array(item),
  nextCursor: z.exactOptional(cursorValue),
  dueDates: z.exactOptional(
    z.array(z.strictObject({ dueDate, count: z.int().check(z.positive()) })),
  ),
})
// Only the first page by date carries the totals, including the undated items.
const firstByDate = page.check(
  z.refine(({ items, dueDates }) => {
    const counted = new Set(dueDates?.map((entry) => entry.dueDate))
    return items.every((row) => counted.has(row.dueDate))
  }),
)

const registry: Registry = [
  [
    'listMyWork',
    {
      ...read('/open/v1/my-work'),
      query: ['limit', 'sort', 'includeCompleted', 'cursor'],
    },
  ],
]

export function connectMyWork(token: Token) {
  const request = createTransport(registry, token)
  return {
    listMyWork: async (
      options: z.input<typeof question>,
      signal: Cancellation,
    ) => {
      const { sort, includeCompleted, cursor } = question.parse(options)
      const { value } = await request('listMyWork', {
        query: {
          limit: '50',
          sort,
          includeCompleted: String(includeCompleted),
          ...(cursor !== undefined && { cursor }),
        },
        signal,
      })
      const answer =
        sort === 'dueDate' && cursor === undefined ? firstByDate : page
      return answer.parse(value)
    },
  }
}
