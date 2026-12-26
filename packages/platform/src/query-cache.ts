import {
  type InferDataFromTag,
  MutationCache,
  notifyManager,
  QueryCache,
  QueryClient,
  type QueryKey,
} from '@tanstack/react-query'

export type Principal = {
  readonly tenantId: string
  readonly memberId: string
  readonly name: string
  readonly login?: string
  // Personal accounts change their password in the account center.
  readonly canChangePassword?: boolean
  readonly tenantAdmin: boolean
}

const gc = { metadata: 600_000, detail: 120_000, window: 30_000, preview: 0 }

// During revocation a subscriber must not interrupt cancellation or removal.
class CacheCleanup {
  #errors: unknown[] | undefined
  #retired = false
  #drained = false

  retire() {
    this.#retired = true
  }

  get retired() {
    return this.#retired
  }

  requireActive() {
    if (this.#retired) throw new Error('CACHE_RETIRED')
  }

  guard<T extends { type: string }>(listener: (event: T) => void) {
    return (event: T) => {
      if (this.retired && event.type !== 'removed') return
      try {
        listener(event)
      } catch (error) {
        if (!this.#errors) throw error
        this.#errors.push(error)
      }
    }
  }

  run(
    client: SessionClient,
    queries: SessionQueries,
    mutations: SessionMutations,
  ) {
    // Retirement may interrupt an ordinary clear after its cache snapshot.
    const outer = this.#errors
    if (this.#drained || (outer && !this.retired)) return
    if (this.retired) this.#drained = true
    const errors: unknown[] = []
    this.#errors = errors
    const attempt = (step: () => void) => {
      try {
        step()
      } catch (error) {
        errors.push(error)
      }
    }
    try {
      if (this.retired)
        attempt(() => {
          client.disconnect()
        })
      attempt(() => {
        void client.cancelQueries(undefined, { revert: false, silent: true })
      })
      for (const query of queries.getAll())
        attempt(() => {
          queries.remove(query)
        })
      for (const mutation of mutations.getAll())
        attempt(() => {
          mutations.remove(mutation)
        })
    } finally {
      if (this.retired) {
        queries.disconnect()
        mutations.disconnect()
      }
      this.#errors = outer
    }
    if (errors.length) throw new AggregateError(errors, 'CACHE_CLEAR')
  }
}

class SessionQueries extends QueryCache {
  constructor(private readonly cleanup: CacheCleanup) {
    super()
  }
  override build: QueryCache['build'] = (client, options, state) => {
    this.cleanup.requireActive()
    return super.build(client, options, state)
  }
  override add(query: Parameters<QueryCache['add']>[0]) {
    this.cleanup.requireActive()
    super.add(query)
  }
  override subscribe(listener: Parameters<QueryCache['subscribe']>[0]) {
    this.cleanup.requireActive()
    return super.subscribe(this.cleanup.guard(listener))
  }
  disconnect() {
    this.listeners.clear()
  }
}
class SessionMutations extends MutationCache {
  constructor(private readonly cleanup: CacheCleanup) {
    super()
  }
  override build: MutationCache['build'] = (client, options, state) => {
    this.cleanup.requireActive()
    return super.build(client, options, state)
  }
  override add(mutation: Parameters<MutationCache['add']>[0]) {
    this.cleanup.requireActive()
    super.add(mutation)
  }
  override subscribe(listener: Parameters<MutationCache['subscribe']>[0]) {
    this.cleanup.requireActive()
    return super.subscribe(this.cleanup.guard(listener))
  }
  disconnect() {
    this.listeners.clear()
  }
}

class SessionClient extends QueryClient {
  #mounts = 0
  constructor(
    private readonly cleanup = new CacheCleanup(),
    private readonly queries = new SessionQueries(cleanup),
    private readonly mutations = new SessionMutations(cleanup),
  ) {
    super({
      queryCache: queries,
      mutationCache: mutations,
      defaultOptions: {
        queries: {
          retry: false,
          gcTime: 0,
          // Without a network a reading fails at once, instead of waiting in silence.
          networkMode: 'always',
          // That mode alone would turn this off.
          refetchOnReconnect: true,
        },
      },
    })
  }

  get active() {
    return !this.cleanup.retired
  }

  override mount() {
    this.cleanup.requireActive()
    if (++this.#mounts === 1) super.mount()
  }

  override unmount() {
    if (this.#mounts > 0 && --this.#mounts === 0) super.unmount()
  }

  retire = () => {
    this.cleanup.retire()
    return () => {
      this.cleanup.run(this, this.queries, this.mutations)
    }
  }

  disconnect() {
    if (this.#mounts > 0) {
      this.#mounts = 0
      super.unmount()
    }
  }

  // A stale rollback is a skipped update, including when called from a microtask.
  override setQueryData<
    T = unknown,
    K extends QueryKey = QueryKey,
    Data = InferDataFromTag<T, K>,
  >(
    ...args: Parameters<typeof QueryClient.prototype.setQueryData<T, K, Data>>
  ) {
    return this.cleanup.retired
      ? undefined
      : super.setQueryData<T, K, Data>(...args)
  }

  override clear() {
    if (!this.cleanup.retired)
      this.cleanup.run(this, this.queries, this.mutations)
  }
}

// The page learns of a changed answer before anything that follows the change. The usual
// timer is later, and a page that drops its unsaved value then shows the old one in between.
function notifyAtOnce(notify: () => void) {
  void Promise.resolve().then(notify)
}

export function queryScope(principal: Principal, epoch: number) {
  notifyManager.setScheduler(notifyAtOnce)
  const prefix = [principal.tenantId, principal.memberId, epoch] as const
  const session = new SessionClient()
  const client: QueryClient = session
  const key = (kind: keyof typeof gc, ...parts: readonly unknown[]) =>
    [...prefix, kind, ...parts] as const
  for (const kind of Object.keys(gc) as (keyof typeof gc)[]) {
    client.setQueryDefaults(key(kind), { gcTime: gc[kind] })
  }
  return {
    client,
    key,
    retire: session.retire,
    isActive: () => session.active,
  }
}
