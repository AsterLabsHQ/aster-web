import type {
  AccessApi,
  AccessPlace,
  AccessRefusal,
} from '@aster/spaces/members'
import { HttpError } from '@aster/transport'
import { connectAccess } from '@aster/transport/members'
import { settle, type Server } from './guard'

function refusal(error: unknown): AccessRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 403 || error.status === 404) return 'hidden'
  switch (error.code) {
    case 'invalid_project_access_request':
    case 'invalid_space_access_request':
      return 'invalid'
    case 'project_access_request_pending':
    case 'space_access_request_pending':
    case 'project_access_request_already_member':
    case 'space_access_request_already_member':
      return 'changed'
    case 'stale_project_access_request':
    case 'stale_space_access_request':
    case 'space_access_request_decision_conflict':
      return 'taken'
    case 'project_access_request_applicant_inactive':
    case 'space_access_request_applicant_inactive':
      return 'inactive'
    case 'idempotency_conflict':
      return 'key'
    default:
      return 'failed'
  }
}

// Both lists put the newest request first, including a withdrawal after a rejection.
const mine = { view: 'mine', limit: 1 } as const
function waiting(cursor: string | undefined) {
  return {
    view: 'review',
    status: 'pending',
    ...(cursor !== undefined && { cursor }),
  } as const
}

export function openRequests({ token, guard }: Server) {
  const calls = connectAccess(token)
  const read = settle(guard, refusal)
  function project(id: string): AccessApi {
    return {
      availability: async (signal) => {
        const result = await read(
          calls.getProjectAccessAvailability(id, signal),
        )
        if (typeof result === 'string') return result
        const { projectName, ...state } = result
        return { name: projectName, ...state }
      },
      latest: async (signal) => {
        const page = await read(
          calls.listProjectAccessRequests(id, mine, signal),
        )
        return typeof page === 'string' ? page : page.items[0]
      },
      detail: (request, signal) =>
        read(calls.getProjectAccessRequest(id, request, signal)),
      review: (cursor, signal) =>
        read(calls.listProjectAccessRequests(id, waiting(cursor), signal)),
      submit: ({ role, reason }, key) =>
        read(
          calls.submitProjectAccessRequest(
            id,
            { requestedRole: role, ...(reason !== '' && { reason }) },
            key,
          ),
        ),
      withdraw: (request, expectedRevision) =>
        read(
          calls.withdrawProjectAccessRequest(id, request, { expectedRevision }),
        ),
      decide: async ({ id: request, revision }, choice) => {
        if (revision === undefined) return 'invalid'
        return read(
          calls.decideProjectAccessRequest(id, request, {
            expectedRevision: revision,
            decision: choice.decision,
            ...(choice.decision === 'approve' && { grantedRole: choice.role }),
          }),
        )
      },
    }
  }

  function space(id: string): AccessApi {
    return {
      availability: async (signal) => {
        const result = await read(calls.getSpaceAccessAvailability(id, signal))
        if (typeof result === 'string') return result
        const { spaceName, ...state } = result
        return { name: spaceName, ...state }
      },
      latest: async (signal) => {
        const page = await read(calls.listSpaceAccessRequests(id, mine, signal))
        return typeof page === 'string' ? page : page.items[0]
      },
      detail: (request, signal) =>
        read(calls.getSpaceAccessRequestDetail(id, request, signal)),
      review: (cursor, signal) =>
        read(calls.listSpaceAccessRequests(id, waiting(cursor), signal)),
      submit: ({ reason }, key) =>
        read(calls.submitSpaceAccessRequest(id, { reason }, key)),
      decide: ({ id: request }, { decision }) =>
        read(calls.decideSpaceAccessRequest(id, request, { decision })),
    }
  }
  const adapters = { project, space }
  return ({ kind, id }: AccessPlace) => adapters[kind](id)
}
