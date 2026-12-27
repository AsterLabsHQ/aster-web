import type { InvitationsApi } from '@aster/organization/invitations'
import { connectInvitations } from '@aster/transport/invitations'
import type { Api } from '../composition'
import { invitationRefusal } from './invitation-refusal'
import { organizationCalls } from './organization'

export function openInvitations(
  { server, spaces }: Pick<Api, 'server' | 'spaces'>,
  onLost: () => void,
): InvitationsApi {
  const api = connectInvitations(server.token)
  const { read, write } = organizationCalls(server, onLost, invitationRefusal)
  return {
    list: (cursor, signal) => read(api.listTenantInvitations(cursor, signal)),
    places: async (signal) => {
      const [allSpaces, projects] = await Promise.all([
        spaces.listSpaces(signal),
        spaces.listProjects(signal),
      ])
      return { spaces: allSpaces, projects }
    },
    create: async (batch) => {
      const result = await write(api.createTenantInvitations(batch))
      if (typeof result === 'string') return result
      if ('refusedIndex' in result)
        return {
          reason:
            result.code === 'already_tenant_member' ? 'member' : 'pending',
          index: result.refusedIndex,
        }
      return { items: result }
    },
    resend: (id) => write(api.resendTenantInvitation(id)),
    withdraw: (id) =>
      write(api.revokeTenantInvitation(id).then(() => undefined)),
  }
}
