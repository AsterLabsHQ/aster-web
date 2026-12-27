import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  moment,
  positiveRevision,
  read,
  send,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

const availability = {
  member: z.boolean(),
  canRequest: z.boolean(),
  pendingRequestId: z.exactOptional(id),
}
const projectAvailability: z.ZodMiniType<Schemas['ProjectAccessAvailability']> =
  z.strictObject({ ...availability, projectName: z.string() })
const spaceAvailability: z.ZodMiniType<Schemas['SpaceAccessAvailability']> =
  z.object({ ...availability, spaceName: z.string() })

const role = z.enum(['viewer', 'editor'])
const decision = z.enum(['approve', 'reject'])
const details = {
  id,
  applicantMemberId: id,
  applicantName: z.string(),
  createdAt: moment,
  decidedAt: z.exactOptional(moment),
  decidedByMemberId: z.exactOptional(id),
  decidedByName: z.exactOptional(z.string()),
}
const reason = z
  .string()
  .check(z.refine((value) => Array.from(value).length <= 500))
const projectRequest: z.ZodMiniType<Schemas['ProjectAccessRequest']> =
  z.strictObject({
    ...details,
    reason,
    requestedRole: role,
    grantedRole: z.exactOptional(role),
    status: z.enum(['pending', 'approved', 'rejected', 'withdrawn', 'closed']),
    revision: positiveRevision,
  })
const spaceRequest: z.ZodMiniType<Schemas['SpaceAccessRequest']> =
  z.strictObject({
    ...details,
    reason: reason.check(z.minLength(1)),
    status: z.enum(['pending', 'approved', 'rejected', 'superseded']),
    replacesRequestId: z.exactOptional(id),
  })
const nextCursor = z.exactOptional(
  z.string().check(z.minLength(1), z.maxLength(512)),
)
const projectPage: z.ZodMiniType<Schemas['ProjectAccessRequestPage']> =
  z.strictObject({
    items: z.array(projectRequest).check(z.maxLength(100)),
    nextCursor,
  })
const spacePage: z.ZodMiniType<Schemas['SpaceAccessRequestPage']> =
  z.strictObject({
    items: z.array(spaceRequest).check(z.maxLength(100)),
    nextCursor,
  })

const submittedReason = z.string().check(
  z.trim(),
  z.refine((value) => Array.from(value).length <= 500),
)
const askProject: z.ZodMiniType<Body<'submitProjectAccessRequest'>> =
  z.strictObject({
    requestedRole: role,
    reason: z.exactOptional(submittedReason),
  })
const askSpace: z.ZodMiniType<Body<'submitSpaceAccessRequest'>> =
  z.strictObject({
    reason: submittedReason.check(z.minLength(1)),
    replacesRequestId: z.exactOptional(id),
  })
const withdraw: z.ZodMiniType<Body<'withdrawProjectAccessRequest'>> =
  z.strictObject({ expectedRevision: positiveRevision })
const decideProject: z.ZodMiniType<Body<'decideProjectAccessRequest'>> = z
  .strictObject({
    decision,
    expectedRevision: positiveRevision,
    grantedRole: z.exactOptional(role),
  })
  .check(
    z.refine(
      (body) => body.decision === 'approve' || body.grantedRole === undefined,
    ),
  )
const decideSpace: z.ZodMiniType<Body<'decideSpaceAccessRequest'>> =
  z.strictObject({ decision })

const project = '/open/v1/projects/{projectId}'
const space = '/open/v1/spaces/{spaceId}'
const projects = project + '/access-requests'
const spaces = space + '/access-requests'
const projectRow = projects + '/{requestId}'
const spaceRow = spaces + '/{requestId}'
const query = ['view', 'status', 'limit', 'cursor']
const projectConflicts = { stale_project_access_request: 'diff' } as const
const registry: Registry = [
  ['getProjectAccessAvailability', read(project + '/access-availability')],
  ['getSpaceAccessAvailability', read(space + '/access-availability')],
  ['listProjectAccessRequests', { ...read(projects), query }],
  ['listSpaceAccessRequests', { ...read(spaces), query }],
  ['getProjectAccessRequest', read(projectRow)],
  ['getSpaceAccessRequestDetail', read(spaceRow)],
  [
    'submitProjectAccessRequest',
    {
      ...send('POST', projects, askProject),
      statuses: [201],
      idempotency: true,
      conflicts: { idempotency_conflict: 'stop' },
    },
  ],
  [
    'submitSpaceAccessRequest',
    {
      ...send('POST', spaces, askSpace),
      statuses: [201],
      idempotency: true,
      conflicts: {
        idempotency_conflict: 'stop',
        stale_space_access_request: 'diff',
      },
    },
  ],
  [
    'withdrawProjectAccessRequest',
    {
      ...send('POST', projectRow + ':withdraw', withdraw),
      conflicts: projectConflicts,
    },
  ],
  [
    'decideProjectAccessRequest',
    {
      ...send('POST', projectRow + ':decide', decideProject),
      conflicts: projectConflicts,
    },
  ],
  [
    'decideSpaceAccessRequest',
    {
      ...send('POST', spaceRow + ':decide', decideSpace),
      conflicts: {
        space_access_request_decision_conflict: 'diff',
        stale_space_access_request: 'diff',
      },
    },
  ],
]

type Question = {
  view: 'mine' | 'review'
  status?: 'pending' | 'rejected'
  limit?: number
  cursor?: string
}
function filters({ view, status, limit, cursor }: Question) {
  return {
    view,
    ...(status !== undefined && { status }),
    ...(limit !== undefined && { limit: String(limit) }),
    ...(cursor !== undefined && { cursor }),
  }
}

export function connectAccess(token: Token) {
  const request = createTransport(registry, token)
  return {
    getProjectAccessAvailability: async (
      projectId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getProjectAccessAvailability', {
        params: { projectId },
        signal,
      })
      return projectAvailability.parse(value)
    },
    getSpaceAccessAvailability: async (
      spaceId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getSpaceAccessAvailability', {
        params: { spaceId },
        signal,
      })
      return spaceAvailability.parse(value)
    },
    getProjectAccessRequest: async (
      projectId: string,
      requestId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getProjectAccessRequest', {
        params: { projectId, requestId },
        signal,
      })
      return projectRequest.parse(value)
    },
    getSpaceAccessRequestDetail: async (
      spaceId: string,
      requestId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('getSpaceAccessRequestDetail', {
        params: { spaceId, requestId },
        signal,
      })
      return spaceRequest.parse(value)
    },
    listProjectAccessRequests: async (
      projectId: string,
      question: Question,
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectAccessRequests', {
        params: { projectId },
        query: filters(question),
        signal,
      })
      return projectPage.parse(value)
    },
    listSpaceAccessRequests: async (
      spaceId: string,
      question: Question,
      signal: Cancellation,
    ) => {
      const { value } = await request('listSpaceAccessRequests', {
        params: { spaceId },
        query: filters(question),
        signal,
      })
      return spacePage.parse(value)
    },
    submitProjectAccessRequest: async (
      projectId: string,
      body: Body<'submitProjectAccessRequest'>,
      idempotencyKey: string,
      signal?: Cancellation,
    ) => {
      const { value } = await request('submitProjectAccessRequest', {
        params: { projectId },
        body,
        idempotencyKey,
        ...(signal && { signal }),
      })
      return projectRequest.parse(value)
    },
    submitSpaceAccessRequest: async (
      spaceId: string,
      body: Body<'submitSpaceAccessRequest'>,
      idempotencyKey: string,
      signal?: Cancellation,
    ) => {
      const { value } = await request('submitSpaceAccessRequest', {
        params: { spaceId },
        body,
        idempotencyKey,
        ...(signal && { signal }),
      })
      return spaceRequest.parse(value)
    },
    withdrawProjectAccessRequest: async (
      projectId: string,
      requestId: string,
      body: Body<'withdrawProjectAccessRequest'>,
      signal?: Cancellation,
    ) => {
      const { value } = await request('withdrawProjectAccessRequest', {
        params: { projectId, requestId },
        body,
        ...(signal && { signal }),
      })
      return projectRequest.parse(value)
    },
    decideProjectAccessRequest: async (
      projectId: string,
      requestId: string,
      body: Body<'decideProjectAccessRequest'>,
      signal?: Cancellation,
    ) => {
      const { value } = await request('decideProjectAccessRequest', {
        params: { projectId, requestId },
        body,
        ...(signal && { signal }),
      })
      return projectRequest.parse(value)
    },
    decideSpaceAccessRequest: async (
      spaceId: string,
      requestId: string,
      body: Body<'decideSpaceAccessRequest'>,
      signal?: Cancellation,
    ) => {
      const { value } = await request('decideSpaceAccessRequest', {
        params: { spaceId, requestId },
        body,
        ...(signal && { signal }),
      })
      return spaceRequest.parse(value)
    },
  }
}
