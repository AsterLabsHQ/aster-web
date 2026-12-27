import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  projectMember,
  projectRole,
  read,
  remove,
  send,
  spaceMember,
  spaceRole,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

export { connectAccess } from './access'
export { connectHandover } from './handover'

const candidate: z.ZodMiniType<
  Pick<Schemas['Member'], 'id' | 'name'> & { kind?: string }
> = z.object({
  id,
  name: z.string(),
  kind: z.exactOptional(displayKind),
})
const candidates = z.object({ items: z.array(candidate) })
const projectRoleChange: z.ZodMiniType<Body<'setProjectMember'>> =
  z.strictObject({ role: projectRole })
const spaceRoleChange: z.ZodMiniType<Body<'setSpaceMember'>> = z.strictObject({
  role: spaceRole,
})

const registry: Registry = [
  [
    'listSpaceMemberCandidates',
    read('/open/v1/spaces/{spaceId}/member-candidates'),
  ],
  [
    'setSpaceMember',
    send(
      'PUT',
      '/open/v1/spaces/{spaceId}/members/{memberId}',
      spaceRoleChange,
    ),
  ],
  ['removeSpaceMember', remove('/open/v1/spaces/{spaceId}/members/{memberId}')],
  [
    'listProjectMemberCandidates',
    read('/open/v1/projects/{projectId}/member-candidates'),
  ],
  [
    'setProjectMember',
    send(
      'PUT',
      '/open/v1/projects/{projectId}/members/{memberId}',
      projectRoleChange,
    ),
  ],
  [
    'removeProjectMember',
    remove('/open/v1/projects/{projectId}/members/{memberId}'),
  ],
]

export function connectMembers(token: Token) {
  const request = createTransport(registry, token)
  return {
    listSpaceCandidates: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('listSpaceMemberCandidates', {
        params: { spaceId },
        signal,
      })
      return candidates.parse(value).items
    },
    setSpaceMember: async (
      params: { spaceId: string; memberId: string },
      body: Body<'setSpaceMember'>,
    ) => {
      const { value } = await request('setSpaceMember', { params, body })
      return spaceMember.parse(value)
    },
    removeSpaceMember: async (params: {
      spaceId: string
      memberId: string
    }) => {
      await request('removeSpaceMember', { params })
    },
    listProjectCandidates: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listProjectMemberCandidates', {
        params: { projectId },
        signal,
      })
      return candidates.parse(value).items
    },
    setProjectMember: async (
      params: { projectId: string; memberId: string },
      body: Body<'setProjectMember'>,
    ) => {
      const { value } = await request('setProjectMember', { params, body })
      return projectMember.parse(value)
    },
    removeProjectMember: async (params: {
      projectId: string
      memberId: string
    }) => {
      await request('removeProjectMember', { params })
    },
  }
}
