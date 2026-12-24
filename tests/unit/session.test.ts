import type { CancellationSignal } from '@aster/platform'
import { expect, it, vi } from 'vitest'
import { Session } from '@aster/identity'

const a = {
  tenantId: 'north',
  memberId: 'one',
  name: 'Maya',
  tenantAdmin: false,
}
const b = {
  tenantId: 'south',
  memberId: 'one',
  name: 'Maya',
  tenantAdmin: false,
}

it('notifies every subscriber and disposes the old scope before reporting failures', async () => {
  let finish!: (value: typeof a) => void
  const renew = vi.fn(
    (_signal: CancellationSignal) =>
      new Promise<typeof a>((resolve) => {
        finish = resolve
      }),
  )
  const session = new Session({ verify: () => Promise.resolve(a), renew })
  await session.verify()
  const old = session.read()
  if (old.state !== 'authenticated') throw Error('Expected authenticated scope')
  const { client, key } = old.queries
  client.setQueryData(key('detail'), 'payload')
  client.setQueryData(key('detail', 2), 'second')
  const queries = client.getQueryCache()
  const mutations = client.getMutationCache()
  let active!: AbortSignal
  const fetch = client.query({
    queryKey: key('detail', 3),
    queryFn: ({ signal }) =>
      new Promise<never>((_resolve, reject) => {
        active = signal
        signal.addEventListener(
          'abort',
          () => {
            reject(new Error('aborted'))
          },
          {
            once: true,
          },
        )
      }),
  })
  for (const id of [1, 2])
    mutations.build(client, { mutationKey: key('detail', id) })
  const removed = vi.fn()
  for (const cache of [queries, mutations]) {
    cache.subscribe(({ type }) => {
      if (type === 'removed') throw new Error('cache listener failed')
    })
    cache.subscribe(({ type }) => {
      if (type === 'removed') removed()
    })
  }
  const cancel = vi.spyOn(client, 'cancelQueries')
  const seen: unknown[] = []
  session.subscribe(() => {
    throw new Error('listener failed')
  })
  session.subscribe(() => {
    seen.push(session.read(), old.resources.signal.aborted)
  })
  old.resources.own(() => {
    throw new Error('cleanup failed')
  })
  const pending = session.renew()
  const locked = { state: 'locked', epoch: old.epoch + 1 }
  let reported: unknown
  try {
    session.lock()
  } catch (error) {
    reported = error
  }
  if (!(reported instanceof AggregateError))
    throw Error('Expected aggregated failures')
  expect(reported.message).toBe('SESSION_PUBLISH')
  expect(queries.getAll()).toEqual([])
  expect(mutations.getAll()).toEqual([])
  expect(active.aborted).toBe(true)
  await expect(fetch).rejects.toThrow('CancelledError')
  expect(removed).toHaveBeenCalledTimes(5)
  expect(reported.errors).toHaveLength(3)
  expect(reported.errors[1]).toMatchObject({ message: 'RESOURCE_DISPOSE' })
  expect(reported.errors[2]).toMatchObject({
    message: 'CACHE_CLEAR',
    errors: Array.from({ length: 5 }, () => new Error('cache listener failed')),
  })
  expect(seen).toEqual([locked, false])
  expect(renew.mock.calls[0]?.[0].aborted).toBe(true)
  expect(cancel).toHaveBeenCalledOnce()
  expect(client.getQueryCache().getAll()).toHaveLength(0)
  expect(old.resources.signal.aborted).toBe(true)
  finish(b)
  await pending
  expect(session.read()).toEqual(locked)
})

it('permanently retires writes and both cache builders before notifying subscribers', async () => {
  const session = new Session({
    verify: () => Promise.resolve(a),
    renew: () => Promise.resolve(a),
  })
  await session.verify()
  const old = session.read()
  if (old.state !== 'authenticated') throw Error('Expected authenticated scope')
  const { client, key } = old.queries
  const queries = client.getQueryCache()
  const mutations = client.getMutationCache()
  const queryKey = key('detail', 1)
  client.mount()
  client.mount()
  client.setQueryData(queryKey, 'first')
  client.clear()
  expect(client.setQueryData(queryKey, 'next')).toBe('next')
  const saved = queries.build(client, { queryKey })
  const savedMutation = mutations.build(client, { mutationKey: queryKey })
  const wrote = vi.fn(() => 'late')
  const late = key('detail', 3)
  const order: string[] = []
  session.subscribe(() => {
    order.push('mask')
    client.setQueryData(queryKey, wrote)
    client.clear()
  })
  old.resources.own(() => {
    order.push('dispose')
    client.setQueryData(late, 'late')
  })
  for (const cache of [queries, mutations]) {
    cache.subscribe(({ type }) => {
      if (type !== 'removed') return
      order.push(type)
      client.setQueryData(late, 'late')
    })
  }
  const deferred = Promise.resolve().then(() =>
    client.setQueryData(late, 'late'),
  )
  session.lock()
  expect(order).toEqual(['mask', 'dispose', 'removed', 'removed'])
  expect(wrote).not.toHaveBeenCalled()
  expect(client.getQueryData(late)).toBeUndefined()
  await expect(deferred).resolves.toBeUndefined()
  expect(client.getQueryData(late)).toBeUndefined()
  expect(queries.hasListeners()).toBe(false)
  expect(mutations.hasListeners()).toBe(false)
  expect(() => {
    queries.add(saved)
  }).toThrow('CACHE_RETIRED')
  expect(() => {
    mutations.add(savedMutation)
  }).toThrow('CACHE_RETIRED')
  expect(() => queries.build(client, { queryKey })).toThrow('CACHE_RETIRED')
  expect(() => mutations.build(client, { mutationKey: queryKey })).toThrow(
    'CACHE_RETIRED',
  )
  client.unmount()
  expect(() => {
    client.mount()
  }).toThrow('CACHE_RETIRED')
  expect(queries.getAll()).toEqual([])
  expect(mutations.getAll()).toEqual([])
})

it('retires even when a normal clear is already delivering removal notifications', async () => {
  const session = new Session({
    verify: () => Promise.resolve(a),
    renew: () => Promise.resolve(a),
  })
  await session.verify()
  const old = session.read()
  if (old.state !== 'authenticated') throw Error('Expected authenticated scope')
  const { client, key } = old.queries
  client.setQueryData(key('detail', 1), 'first')
  client.getQueryCache().subscribe(({ type }) => {
    if (type === 'removed' && session.read() === old) {
      client.setQueryData(key('detail', 2), 'interrupted')
      session.lock()
    }
  })
  client.clear()
  expect(session.read().state).toBe('locked')
  expect(client.getQueryCache().getAll()).toEqual([])
})

it('keeps a synchronous revocation during principal cleanup masked', async () => {
  const session = new Session({
    verify: () => Promise.resolve(a),
    renew: () => Promise.resolve(b),
  })
  await session.verify()
  const first = session.read()
  if (first.state !== 'authenticated')
    throw Error('Expected authenticated scope')
  first.resources.own(() => {
    session.lock()
  })
  await session.renew()
  expect(session.read()).toEqual({ state: 'locked', epoch: first.epoch + 2 })
})

it('a new verification supersedes stale credentials before the previous adapter resolves', async () => {
  let release: (value: typeof a) => void = () => {
    throw new Error('missing verification')
  }
  const verify = vi
    .fn((_signal: CancellationSignal) => Promise.resolve(b))
    .mockImplementationOnce(
      () =>
        new Promise<typeof a>((resolve) => {
          release = resolve
        }),
    )
  const session = new Session({ verify, renew: () => Promise.resolve(b) })
  const seen: string[] = []
  const unsubscribe = session.subscribe(() => {
    seen.push(session.read().state)
  })
  const pending = session.verify()
  await session.verify()
  expect(verify.mock.calls[0]?.[0].aborted).toBe(true)
  release(a)
  await pending
  expect(session.read()).toMatchObject({ state: 'authenticated', principal: b })
  unsubscribe()
  session.logout()
  expect(seen).toEqual(['unknown', 'unknown', 'authenticated'])
})

it('never authenticates without an adapter, masks on logout and failed verification', async () => {
  const unconfigured = new Session()
  await unconfigured.verify()
  expect(unconfigured.read().state).toBe('unknown')
  await expect(unconfigured.renew()).rejects.toThrow('SESSION_MASKED')
  const session = new Session({
    verify: () => Promise.resolve(null),
    renew: () => Promise.resolve(a),
  })
  await session.verify()
  expect(session.read().state).toBe('anonymous')
  // The sign-in page stays while the session that it opened is read.
  const again = session.verify()
  expect(session.read().state).toBe('anonymous')
  await again
  const failed = new Session({
    verify: () => Promise.reject(new Error('offline')),
    renew: () => Promise.resolve(null),
  })
  await failed.verify()
  expect(failed.read().state).toBe('locked')
})

it('joins concurrent renewals and keeps the same cache for an unchanged principal', async () => {
  const renew = vi.fn(() => Promise.resolve(a))
  const session = new Session({ verify: () => Promise.resolve(a), renew })
  await session.verify()
  const initial = session.read()
  expect(initial.state).toBe('authenticated')
  await Promise.all([session.renew(), session.renew(), session.renew()])
  expect(renew).toHaveBeenCalledTimes(1)
  expect(session.read()).toBe(initial)
  await session.renew()
  expect(renew).toHaveBeenCalledTimes(2)
})

it('publishes a lock before cleanup and drops a late renewal even if it ignores abort', async () => {
  let release: (value: typeof a) => void = () => {
    throw new Error('missing renewal')
  }
  const renew = vi.fn(
    (_signal: CancellationSignal) =>
      new Promise<typeof a>((resolve) => {
        release = resolve
      }),
  )
  const session = new Session({ verify: () => Promise.resolve(a), renew })
  await session.verify()
  const first = session.read()
  if (first.state !== 'authenticated') throw new Error('expected authenticated')
  const { client, key } = first.queries
  client.setQueryData(key('detail', 1), 'payload')
  const cleanup = vi.fn(() => session.read().state)
  first.resources.own(cleanup)
  const pending = session.renew()
  session.lock()
  expect(renew.mock.calls[0]?.[0].aborted).toBe(true)
  expect(cleanup).toHaveReturnedWith('locked')
  expect(client.getQueryCache().getAll()).toHaveLength(0)
  release(a)
  await pending
  expect(session.read().state).toBe('locked')
})

it('partitions cache identity and expiry and rejects old generation responses', async () => {
  const session = new Session({
    verify: () => Promise.resolve(a),
    renew: () => Promise.resolve(b),
  })
  await session.verify()
  const old = session.read()
  if (old.state !== 'authenticated') throw new Error('expected authenticated')
  const { client, key } = old.queries
  expect(key('detail')).toEqual(['north', 'one', old.epoch, 'detail'])
  for (const [kind, expected] of [
    ['metadata', 600000],
    ['detail', 120000],
    ['window', 30000],
    ['preview', 0],
  ] as const) {
    expect(client.getQueryDefaults(key(kind)).gcTime).toBe(expected)
  }
  let release: (value: string) => void = () => {
    throw new Error('missing task')
  }
  const write = vi.fn()
  const task = old.resources.run(
    () =>
      new Promise<string>((resolve) => {
        release = resolve
      }),
    write,
  )
  await session.renew()
  release('late')
  await task
  expect(write).not.toHaveBeenCalled()
  const next = session.read()
  if (next.state !== 'authenticated') throw new Error('expected authenticated')
  expect(next.epoch).toBeGreaterThan(old.epoch)
  expect(next.queries.client).not.toBe(client)
  expect(next.queries.key('detail')).toEqual([
    'south',
    'one',
    next.epoch,
    'detail',
  ])
  session.logout()
  expect(next.resources.signal.aborted).toBe(true)
  expect(session.read().state).toBe('anonymous')
})
