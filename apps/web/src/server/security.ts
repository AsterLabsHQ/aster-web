import type { SecurityApi, SecurityRefusal } from '@aster/identity/security'
import { HttpError } from '@aster/transport'
import { connectSecurity } from '@aster/transport/security'
import { settle, type Server } from './guard'

function refusal(error: unknown): SecurityRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 403) return 'forbidden'
  if (error.status === 409) {
    if (error.code === 'last_sign_in_method') return 'last'
    if (error.code === 'current_member_session') return 'current'
    if (error.code === 'identity_provider_unavailable') return 'unavailable'
  }
  return 'failed'
}

export function openSecurity({
  token,
  guard,
  checkRights,
}: Server): SecurityApi {
  const api = connectSecurity(token)
  const change = settle(guard, refusal)
  return {
    sessions: (signal) => guard(api.listOwnSessions(signal)),
    services: async (signal) => {
      const [methods, linked] = await guard(
        Promise.all([
          api.getSignInMethods(signal),
          api.listOwnIdentityLinks(signal),
        ]),
      )
      return { available: methods.connections, linked }
    },
    end: async (id) => {
      try {
        await guard(api.endOwnSession(id))
      } catch (error) {
        if (
          error instanceof HttpError &&
          error.status === 404 &&
          error.code === 'member_session_not_found'
        )
          return undefined
        return refusal(error)
      }
      return undefined
    },
    endOthers: async () =>
      (await change(api.endOtherOwnSessions())) ?? undefined,
    start: async (connectionId) => {
      const result = await change(api.startOwnIdentityLink({ connectionId }))
      if (typeof result === 'string') return result
      if (Date.parse(result.expiresAt) <= Date.now()) return 'unavailable'
      return { url: result.url }
    },
    disconnect: async (id) => {
      const reason = await change(api.removeOwnIdentityLink(id))
      if (reason !== undefined) return reason
      // Disconnecting the service may have ended this very session.
      await checkRights()
      return undefined
    },
  }
}
