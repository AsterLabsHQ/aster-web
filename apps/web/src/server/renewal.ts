import type { Session } from '@aster/identity'
import { scheduleRenewal, type RenewalHost } from '@aster/identity/renewal'
import { HttpError } from '@aster/transport'
import type { connectSession } from '@aster/transport/session'

export { renewalHost } from '@aster/platform/browser'

export function startRenewal(
  session: Session,
  calls: ReturnType<typeof connectSession>,
  host: RenewalHost,
) {
  scheduleRenewal(
    session,
    {
      lifetime: calls.lifetime,
      checkSession: calls.checkSession,
      renewSession: async (signal) => {
        try {
          return await calls.renewSession(signal)
        } catch (error) {
          // The cookie changed between the read and the write. Never replay the POST.
          if (
            error instanceof HttpError &&
            error.code === 'csrf_token_required'
          )
            return calls.checkSession(signal)
          throw error
        }
      },
    },
    host,
  )
}
