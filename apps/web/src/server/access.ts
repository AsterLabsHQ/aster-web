import type {
  Credentials,
  Invitation,
  InvitationFailure,
  PasswordChange,
  PasswordRefusal,
  Session,
  SignInFailure,
} from '@aster/identity'
import type { CancellationSignal } from '@aster/platform'
import { HttpError } from '@aster/transport'
import type { connectSession } from '@aster/transport/session'
import type { Guard } from './guard'

function signInFailure(error: unknown): SignInFailure {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 401)
    return error.code === 'unauthenticated' ? 'noOrganization' : 'rejected'
  return error.status === 429 ? 'limited' : 'failed'
}
function invitationFailure(error: unknown): InvitationFailure {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 404) return 'gone'
  return error.status === 429 ? 'limited' : 'failed'
}
function passwordRefusal(error: unknown): PasswordRefusal {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 403) {
    if (error.code === 'invalid_current_password') return 'rejected'
    if (error.code === 'account_password_required') return 'none'
    return 'failed'
  }
  return error.status === 429 ? 'limited' : 'failed'
}

// What a person can do in front of the product, and the way out of it.
export function createAccess(
  api: ReturnType<typeof connectSession>,
  session: Session,
  guard: Guard,
) {
  // The server sets the session. Reading it back proves that the browser kept it.
  async function enter() {
    await session.verify()
    return session.read().state === 'authenticated'
  }
  let leaving: Promise<boolean> | undefined
  async function signOut() {
    try {
      await api.signOut()
    } catch (error) {
      const status = error instanceof HttpError ? error.status : undefined
      // Another tab signed in again. The next attempt has the token of that session.
      if (status === 403 && session.read().state === 'authenticated')
        await session.renew()
      if (status !== 401) return false
    }
    session.logout()
    return true
  }
  return {
    signIn: async (
      credentials: Credentials,
    ): Promise<SignInFailure | undefined> => {
      try {
        await api.signIn(credentials)
      } catch (error) {
        return signInFailure(error)
      }
      return (await enter()) ? undefined : 'failed'
    },
    openInvitation: async (
      token: string,
      signal: CancellationSignal,
    ): Promise<Invitation | InvitationFailure> => {
      try {
        const { tenantName, memberName, login } = await api.inspectInvitation(
          { token },
          signal,
        )
        return { organization: tenantName, name: memberName, login }
      } catch (error) {
        return invitationFailure(error)
      }
    },
    setPassword: async (
      token: string,
      password: string,
    ): Promise<InvitationFailure | undefined> => {
      try {
        await api.setPassword({ token, password })
      } catch (error) {
        return invitationFailure(error)
      }
      await enter()
      return
    },
    changePassword: async (
      change: PasswordChange,
    ): Promise<PasswordRefusal | undefined> => {
      try {
        await guard(api.changePassword(change))
        // The server replaced the cookie. Read its CSRF token before another write.
        await guard(session.renew('passwordChanged'))
      } catch (error) {
        return passwordRefusal(error)
      }
      return
    },
    // `false`: the session is still open. Pressing twice asks once.
    signOut: () => {
      leaving ??= signOut().finally(() => {
        leaving = undefined
      })
      return leaving
    },
  }
}
export type Access = ReturnType<typeof createAccess>
