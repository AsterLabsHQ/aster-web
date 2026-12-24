import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import { projectMember, read, spaceMember, type Registry } from './operations'

const projectMembers = z.object({ items: z.array(projectMember) })
const spaceMembers = z.object({ items: z.array(spaceMember) })

const registry: Registry = [
  ['listSpaceMembers', read('/open/v1/spaces/{spaceId}/members')],
  ['listProjectMembers', read('/open/v1/projects/{projectId}/members')],
]

export function connectPeople(token: Token) {
  const request = createTransport(registry, token)
  return {
    listSpaceMembers: async (spaceId: string, signal: Cancellation) => {
      const { value } = await request('listSpaceMembers', {
        params: { spaceId },
        signal,
      })
      return spaceMembers.parse(value).items
    },
    listMembers: async (projectId: string, signal: Cancellation) => {
      const { value } = await request('listProjectMembers', {
        params: { projectId },
        signal,
      })
      return projectMembers.parse(value).items
    },
  }
}
