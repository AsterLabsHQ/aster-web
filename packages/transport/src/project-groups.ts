import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  positiveRevision,
  read,
  type Registry,
  type Schemas,
} from './operations'

export const departmentId = z.guid().check(z.lowercase())
// The server counts Unicode characters, including an astral character as one.
export const groupName = z
  .string()
  .check(
    z.refine((value) => value.trim() !== '' && Array.from(value).length <= 120),
  )
export const groupSummary = z.object({
  id,
  spaceId: z.exactOptional(id),
  name: groupName,
  active: z.boolean(),
  revision: positiveRevision,
  memberCount: z.exactOptional(z.int().check(z.nonnegative())),
}) satisfies z.ZodMiniType<Schemas['TenantPermissionGroupSummary']>

const groups = z.object({ items: z.array(groupSummary) })
const registry: Registry = [
  [
    'listProjectPermissionGroups',
    read('/open/v1/projects/{projectId}/permission-groups'),
  ],
]

export function connectProjectGroups(token: Token) {
  const request = createTransport(registry, token)
  return {
    listProjectPermissionGroups: async (
      projectId: string,
      signal: Cancellation,
    ) => {
      const { value } = await request('listProjectPermissionGroups', {
        params: { projectId },
        signal,
      })
      return groups.parse(value).items
    },
  }
}
