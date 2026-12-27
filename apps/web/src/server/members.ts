import type { MemberRefusal, MembersApi } from '@aster/spaces'
import { HttpError } from '@aster/transport'
import { connectMembers } from '@aster/transport/members'
import { connectPeople } from '@aster/transport/people'
import { settle, type Server } from './guard'

export function memberRefusal(error: unknown): MemberRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 409) {
    switch (error.code) {
      case 'last_project_admin':
      case 'last_space_admin':
        return 'lastAdmin'
      case 'member_has_assignments':
        return 'assigned'
    }
  }
  if (error.status === 403) return 'forbidden'
  return error.status === 404 ? 'gone' : 'failed'
}

export function openMembers({ token, guard }: Server): MembersApi {
  const api = connectMembers(token)
  const people = connectPeople(token)
  const settled = settle(guard, memberRefusal)
  return {
    space: {
      list: (spaceId, signal) =>
        guard(people.listSpaceMembers(spaceId, signal)),
      candidates: (spaceId, signal) =>
        guard(api.listSpaceCandidates(spaceId, signal)),
      set: (spaceId, memberId, role) =>
        settled(api.setSpaceMember({ spaceId, memberId }, { role })),
      remove: async (spaceId, memberId) =>
        (await settled(api.removeSpaceMember({ spaceId, memberId }))) ??
        undefined,
    },
    project: {
      list: (projectId, signal) => guard(people.listMembers(projectId, signal)),
      candidates: (projectId, signal) =>
        guard(api.listProjectCandidates(projectId, signal)),
      set: (projectId, memberId, role) =>
        settled(api.setProjectMember({ projectId, memberId }, { role })),
      remove: async (projectId, memberId) =>
        (await settled(api.removeProjectMember({ projectId, memberId }))) ??
        undefined,
    },
  }
}
