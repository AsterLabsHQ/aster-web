import * as z from 'zod/mini'
import { completionTips } from './workflow-settings'
import { changedValues, field, type FormField } from './fields'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const revision = z.string().check(z.regex(/^[0-9a-f]{64}$/))
const outcome = z.enum(['passed', 'failed', 'neutral'])
type Definition = Pick<
  Schemas['ProjectWorkflowNode'],
  'id' | 'name' | 'milestone' | 'formId' | 'completionTips'
> &
  // The server leaves out a default value, which the generated type does not say.
  Partial<Pick<Schemas['ProjectWorkflowNode'], 'completion'>> & {
    conclusion?: Pick<Schemas['ProjectNodeConclusion'], 'options' | 'overall'> &
      Partial<Pick<Schemas['ProjectNodeConclusion'], 'comment' | 'requirePass'>>
  }
const definition: z.ZodMiniType<Definition> = z.object({
  id,
  name: z.string(),
  milestone: z.exactOptional(z.boolean()),
  completionTips,
  completion: z.exactOptional(z.enum(['any', 'all', 'automatic'])),
  formId: z.exactOptional(id),
  conclusion: z.exactOptional(
    z.object({
      options: z.array(z.object({ id, name: z.string(), outcome })),
      comment: z.exactOptional(z.enum(['none', 'optional', 'required'])),
      overall: z.exactOptional(z.enum(['rule', 'independent'])),
      requirePass: z.exactOptional(z.boolean()),
    }),
  ),
})
type Node = Pick<
  Schemas['RecordNodeFlowSnapshot']['nodes'][number],
  | 'nodeId'
  | 'attempt'
  | 'state'
  | 'confirmedMemberIds'
  | 'assigneeIds'
  | 'submissionRevision'
  | 'canSubmit'
  | 'canSubmitOverride'
  | 'returnTargetNodeIds'
  | 'submitFieldIds'
  | 'finishedLate'
> & {
  conclusion?: Pick<Schemas['RecordNodeConclusion'], 'optionId' | 'blocked'>
}
const node: z.ZodMiniType<Node> = z.object({
  nodeId: id,
  attempt: z.int().check(z.nonnegative()),
  state: z.enum(['inactive', 'waiting', 'active', 'completed', 'skipped']),
  confirmedMemberIds: z.array(id),
  assigneeIds: z.exactOptional(z.array(id)),
  submissionRevision: z.exactOptional(revision),
  canSubmit: z.exactOptional(z.boolean()),
  canSubmitOverride: z.exactOptional(z.boolean()),
  returnTargetNodeIds: z.exactOptional(z.array(id)),
  submitFieldIds: z.exactOptional(z.array(id)),
  finishedLate: z.exactOptional(z.boolean()),
  conclusion: z.exactOptional(
    z.object({ optionId: id, blocked: z.exactOptional(z.boolean()) }),
  ),
})
const attempt: z.ZodMiniType<
  Pick<
    Schemas['RecordNodeAttempt'],
    | 'nodeId'
    | 'attempt'
    | 'closedAt'
    | 'returnReason'
    | 'returningMemberId'
    | 'returnTargetNodeId'
  > & {
    votes: Pick<
      Schemas['RecordNodeAttempt']['votes'][number],
      'memberId' | 'confirmedAt' | 'revokedAt'
    >[]
  }
> = z.object({
  nodeId: id,
  attempt: z.int().check(z.positive()),
  votes: z.array(
    z.object({
      memberId: id,
      confirmedAt: moment,
      revokedAt: z.exactOptional(moment),
    }),
  ),
  closedAt: z.exactOptional(moment),
  returnReason: z.exactOptional(z.string()),
  returningMemberId: z.exactOptional(id),
  returnTargetNodeId: z.exactOptional(id),
})
const nodeFlow = z.object({
  nodeFlow: z.object({
    nodes: z.array(definition),
    edges: z.array(z.object({ from: id, to: id })),
  }),
  forms: z.record(
    id,
    z.object({
      fields: z.array(field) satisfies z.ZodMiniType<FormField[]>,
    }),
  ),
  nodes: z.array(node),
  attempts: z.array(attempt),
})

const reason = z.string().check(z.minLength(1), z.maxLength(1000))
const shared = { revision, attempt: z.int().check(z.positive()) }
const result = {
  values: z.exactOptional(changedValues),
  comment: z.exactOptional(z.string().check(z.maxLength(1000))),
  overallConclusionId: z.exactOptional(id),
}
const action = z.discriminatedUnion('action', [
  z.strictObject({
    ...shared,
    ...result,
    action: z.literal('confirm'),
    conclusionId: z.exactOptional(id),
  }),
  z.strictObject({
    ...shared,
    ...result,
    action: z.literal('override_confirm'),
    reason,
  }),
  z.strictObject({
    ...shared,
    action: z.literal('return'),
    targetNodeId: id,
    reason,
  }),
]) satisfies z.ZodMiniType<Body<'actOnRecordNode'>>

const flow = '/open/v1/projects/{projectId}/records/{recordId}/node-flow'
const registry: Registry = [
  ['getRecordNodeFlow', read(flow)],
  [
    'actOnRecordNode',
    {
      ...send('POST', flow + '/nodes/{nodeId}:act', action),
      // The server took it. What comes of it stands in the flow later.
      statuses: [202],
      idempotency: true,
      preconditions: ['submissionRevision', 'attempt'],
    },
  ],
]

export function connectNodes(token: Token) {
  const request = createTransport(registry, token)
  return {
    readNodeFlow: async (
      params: { projectId: string; recordId: string },
      signal: Cancellation,
    ) => {
      const { value } = await request('getRecordNodeFlow', { params, signal })
      return nodeFlow.parse(value)
    },
    actOnNode: async (
      params: { projectId: string; recordId: string; nodeId: string },
      idempotencyKey: string,
      body: z.input<typeof action>,
    ) => {
      await request('actOnRecordNode', { params, idempotencyKey, body })
    },
  }
}
