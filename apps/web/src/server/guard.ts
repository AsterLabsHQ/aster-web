import type { Session } from '@aster/identity'
import { HttpError, type Token } from '@aster/transport'

// The session ended, or another person signed in. What is on the screen follows.
export function createGuard(session: Session) {
  return async function guard<Value>(answer: Promise<Value>) {
    const { epoch } = session.read()
    try {
      const value = await answer
      // Nothing goes on in the name of the person who signed in meanwhile.
      if (session.read().epoch !== epoch) throw new Error('SESSION_OUTDATED')
      return value
    } catch (error) {
      if (!(error instanceof HttpError)) throw error
      // A late refusal says nothing about the next person.
      if (session.read().epoch !== epoch) throw new Error('SESSION_OUTDATED')
      // Another tab signed in again. The next try has the new token.
      const outdated = error.code === 'csrf_token_required'
      if (
        (error.status === 401 || outdated) &&
        session.read().state === 'authenticated'
      )
        await session.renew()
      // It says nothing about the rights of this person.
      throw outdated ? new Error('SESSION_OUTDATED') : error
    }
  }
}
export type Guard = ReturnType<typeof createGuard>

// What every part needs to ask the server.
export type Server = {
  readonly token: Token
  readonly guard: Guard
  // Reads the session again after a refusal that its rights do not explain.
  readonly checkRights: () => Promise<void>
}

// `null`: it does not exist, or this person cannot see it.
export async function orNull<Value>(answer: Promise<Value>) {
  try {
    return await answer
  } catch (error) {
    if (error instanceof HttpError && error.status === 404) return null
    throw error
  }
}

// Waits for the answer, or names the reason of a refusal.
export function settle<Reason>(
  guard: Guard,
  reason: (error: unknown) => Reason,
) {
  return async function settled<Value>(answer: Promise<Value>) {
    try {
      return await guard(answer)
    } catch (error) {
      return reason(error)
    }
  }
}
