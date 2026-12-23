import {
  Session,
  type Credentials,
  type Invitation,
  type InvitationFailure,
  type SignInFailure,
} from '@aster/identity'
import type { CancellationSignal } from '@aster/platform'
import { HttpError, loadConfig } from '@aster/transport'
import type { SpacesApi } from '@aster/spaces'
import { createApi } from '@aster/transport/api'

function signInFailure(error: unknown): SignInFailure {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 401) return 'rejected'
  if (error.status === 429) return 'limited'
  return error.status === 403 && error.code === 'member_identity_not_bound'
    ? 'notMember'
    : 'failed'
}
function invitationFailure(error: unknown): InvitationFailure {
  if (!(error instanceof HttpError)) return 'failed'
  if (error.status === 404) return 'gone'
  return error.status === 429 ? 'limited' : 'failed'
}

// What a person can do in front of the product, and the way out of it.
function createAccess(api: ReturnType<typeof createApi>, session: Session) {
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

function createSpacesApi(
  api: ReturnType<typeof createApi>,
  session: Session,
): SpacesApi {
  // The session ended, or another person signed in. What is on the screen follows.
  async function guard<Value>(answer: Promise<Value>) {
    const { epoch } = session.read()
    try {
      return await answer
    } catch (error) {
      if (
        error instanceof HttpError &&
        error.status === 401 &&
        // A late answer says nothing about the session of the next person.
        session.read().epoch === epoch &&
        session.read().state === 'authenticated'
      )
        await session.renew()
      throw error
    }
  }
  return {
    listSpaces: (signal) => guard(api.listSpaces(signal)),
    listProjects: (signal) => guard(api.listProjects(signal)),
    readWorkspace: async (projectId, signal) => {
      try {
        return await guard(api.readWorkspace(projectId, signal))
      } catch (error) {
        if (error instanceof HttpError && error.status === 404) return null
        throw error
      }
    },
  }
}

export async function bootstrap() {
  const config = await loadConfig()
  const api = createApi()
  // The server has no renewal. Reading the session again keeps what is on the
  // screen while the same person is signed in.
  const session = new Session({
    verify: api.readSession,
    renew: api.readSession,
  })
  return {
    config,
    session,
    access: createAccess(api, session),
    api: createSpacesApi(api, session),
  }
}
