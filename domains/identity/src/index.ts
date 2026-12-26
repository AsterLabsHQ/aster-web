import {
  queryScope,
  ResourceOwner,
  type Principal,
  type CancellationSignal,
} from '@aster/platform'

type Authenticated = {
  state: 'authenticated'
  epoch: number
  principal: Principal
  queries: ReturnType<typeof queryScope>
  resources: ResourceOwner
}
type Masked = {
  state: 'unknown' | 'anonymous' | 'locked'
  epoch: number
  expired?: true
}
export type SessionSnapshot = Authenticated | Masked

export type SessionAdapter = {
  verify: (signal: CancellationSignal) => Promise<Principal | null>
  renew: (signal: CancellationSignal) => Promise<Principal | null>
}

export class Session {
  readonly #listeners = new Set<() => void>()
  #snapshot: SessionSnapshot = { state: 'unknown', epoch: 0 }
  #pending: ResourceOwner | undefined
  #renewal: Promise<void> | undefined
  readonly #adapter: SessionAdapter | undefined

  constructor(adapter?: SessionAdapter) {
    this.#adapter = adapter
  }

  read = () => this.#snapshot
  subscribe = (listener: () => void) => {
    this.#listeners.add(listener)
    return () => {
      this.#listeners.delete(listener)
    }
  }

  #publish(next: SessionSnapshot, cleanup: (() => void)[] = []) {
    this.#snapshot = next
    const failures: unknown[] = []
    for (const step of [...this.#listeners, ...cleanup]) {
      try {
        step()
      } catch (error) {
        failures.push(error)
      }
    }
    if (failures.length) throw new AggregateError(failures, 'SESSION_PUBLISH')
  }

  #mask(state: Masked['state'], expired = false) {
    const previous = this.#snapshot
    const epoch = previous.epoch + 1
    const pending = this.#pending
    this.#renewal = undefined
    this.#pending = undefined
    const cleanup: (() => void)[] = [
      () => {
        pending?.dispose()
      },
    ]
    if (previous.state === 'authenticated') {
      const clearRetired = previous.queries.retire()
      cleanup.push(() => {
        previous.resources.dispose()
      }, clearRetired)
    }
    const next: Masked = { state, epoch }
    if (expired) next.expired = true
    this.#publish(next, cleanup)
    return epoch
  }

  lock() {
    this.#mask('locked')
  }
  logout() {
    this.#mask('anonymous')
  }

  // Somebody who is signed out has nothing to hide, so the sign-in page stays meanwhile.
  verify() {
    const epoch = this.#mask(
      this.#snapshot.state === 'anonymous' ? 'anonymous' : 'unknown',
    )
    return this.#resolve('verify', epoch)
  }

  renew(reason?: 'passwordChanged') {
    if (this.#snapshot.state !== 'authenticated')
      return Promise.reject(new Error('SESSION_MASKED'))
    // An earlier read can only tell us about the old cookie.
    if (reason === 'passwordChanged') this.#renewal = undefined
    this.#renewal ??= this.#resolve('renew', this.#snapshot.epoch)
    return this.#renewal
  }

  // A foreground read always takes precedence over scheduled work.
  maintain(request: SessionAdapter['renew']) {
    if (this.#snapshot.state !== 'authenticated')
      return Promise.reject(new Error('SESSION_MASKED'))
    return this.#renewal ?? this.#resolve(request, this.#snapshot.epoch)
  }

  async #resolve(
    method: keyof SessionAdapter | SessionAdapter['renew'],
    epoch: number,
  ) {
    if (!this.#adapter || this.#snapshot.epoch !== epoch) return
    this.#pending?.dispose()
    const controller = new ResourceOwner()
    this.#pending = controller
    let principal: Principal | null
    try {
      principal =
        typeof method === 'string'
          ? await this.#adapter[method](controller.signal)
          : await method(controller.signal)
    } catch (error) {
      if (this.#pending === controller) {
        if (typeof method !== 'string') throw error
        this.lock()
      }
      return
    } finally {
      if (this.#pending === controller) {
        this.#pending = undefined
        this.#renewal = undefined
      }
    }
    if (controller.signal.aborted || this.#snapshot.epoch !== epoch) return
    if (!principal) {
      this.#mask('anonymous', this.#snapshot.state === 'authenticated')
      return
    }
    const current = this.#snapshot
    if (current.state === 'authenticated') {
      if (
        current.principal.tenantId === principal.tenantId &&
        current.principal.memberId === principal.memberId &&
        current.principal.tenantAdmin === principal.tenantAdmin
      ) {
        if (current.principal.login !== principal.login)
          this.#publish({ ...current, principal })
        return
      }
      epoch = this.#mask('unknown')
      if (this.#snapshot.epoch !== epoch) return
    }
    this.#publish({
      state: 'authenticated',
      epoch,
      principal,
      queries: queryScope(principal, epoch),
      resources: new ResourceOwner(),
    })
  }
}

export {
  SignInPage,
  type Credentials,
  type SignInFailure,
  type SignInPageProps,
} from './sign-in-page'
export {
  InvitationPage,
  type Invitation,
  type InvitationFailure,
  type InvitationPageProps,
} from './invitation-page'
export type { PasswordChange, PasswordRefusal } from './change-password-dialog'
