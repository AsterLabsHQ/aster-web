import * as z from 'zod/mini'
import { batchReads, handoverJob, rejections } from './batch-reading'
import { distinct, previewHash } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import { id, send, type Body, type Registry, type Schemas } from './operations'

type Selection = Omit<Body<'previewMemberHandover'>, 'previewHash'>
type Start = Body<'createMemberHandover'> & { previewHash: string }
const fields = {
  memberId: id,
  successorId: id,
  kinds: z.exactOptional(
    z
      .array(z.enum(['assignee', 'roles', 'nodeOwners']))
      .check(z.minLength(1), z.maxLength(3), z.refine(distinct)),
  ),
  typeIds: z.exactOptional(
    z.array(id).check(z.minLength(1), z.maxLength(100), z.refine(distinct)),
  ),
}
const different = (body: Selection) => body.memberId !== body.successorId
const selection: z.ZodMiniType<Selection> = z
  .strictObject(fields)
  .check(z.refine(different))
const start: z.ZodMiniType<Start> = z
  .strictObject({ ...fields, previewHash })
  .check(z.refine(different))

const count = z.int().check(z.nonnegative())
const preview: z.ZodMiniType<Schemas['MemberHandoverPreview']> = z
  .strictObject({
    assigneeItems: count,
    roleItems: count,
    nodeOwnerItems: count,
    soleActiveNodeItems: count,
    hiddenItems: count,
    blockedItems: count,
    eligibleItems: count,
    rejections,
    previewHash,
  })
  .check(z.refine((plan) => plan.rejections.length <= plan.blockedItems))

const project = '/open/v1/projects/{projectId}'
const path = project + '/member-handovers'
const registry: Registry = [
  ['previewMemberHandover', send('POST', path + ':preview', selection)],
  [
    'createMemberHandover',
    {
      ...send('POST', path, start),
      statuses: [202],
      conflicts: {
        invalid_handover_preview: 'repreview',
        handover_empty: 'repreview',
      },
    },
  ],
]

export function connectHandover(token: Token) {
  const request = createTransport(registry, token)
  return {
    ...batchReads(token, handoverJob),
    previewMemberHandover: async (
      projectId: string,
      body: Selection,
      signal: Cancellation,
    ) => {
      const { value } = await request('previewMemberHandover', {
        params: { projectId },
        body,
        signal,
      })
      return preview.parse(value)
    },
    createMemberHandover: async (projectId: string, body: Start) => {
      const { value } = await request('createMemberHandover', {
        params: { projectId },
        body,
      })
      return handoverJob.parse(value)
    },
  }
}
