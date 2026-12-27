import { HttpError } from '@aster/transport'
import { reportError } from '../policy'
import { settle, type Server } from './guard'

// A project refusal affects only that grant. Losing the organization role masks
// the whole section while the shell checks who is signed in.
export function organizationCalls<Reason extends string>(
  { guard, checkRights }: Server,
  onLost: () => void,
  reason: (status: number, code: string) => Reason,
) {
  let lost = false
  async function checked<Value>(answer: Promise<Value>) {
    try {
      return await guard(answer)
    } catch (error) {
      if (
        !lost &&
        error instanceof HttpError &&
        error.status === 403 &&
        error.code === 'tenant_admin_required'
      ) {
        lost = true
        onLost()
        void checkRights().catch(reportError)
      }
      throw error
    }
  }
  const write = settle(checked, (error) =>
    error instanceof HttpError
      ? reason(error.status, error.code)
      : ('failed' as const),
  )
  async function read<Value>(answer: Promise<Value>) {
    try {
      return await checked(answer)
    } catch (error) {
      if (error instanceof HttpError && error.status === 403) return null
      throw error
    }
  }
  return { read, write }
}
