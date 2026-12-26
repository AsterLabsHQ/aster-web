import { Session } from '@aster/identity'
import type { RenewalHost } from '@aster/identity/renewal'
import { connectSession } from '@aster/transport/session'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { startRenewal } from '../../apps/web/src/server/renewal'
import { member, sessionPath } from '../browser/session'

const minute = 60_000
const hour = 60 * minute
const start = Date.parse('2026-12-22T09:00:00Z')
const iso = (ms: number) => new Date(ms).toISOString()
const refused = (status: number, code: string) =>
  Response.json({ code, message: '' }, { status })

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(start)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

type Handler = (init: RequestInit) => Response | Promise<Response>

// Both tabs have the same cookie. Only their timers and in-memory tokens are local.
function origin(remaining: number, limit = 7 * 24 * hour) {
  const account = {
    ...member,
    expiresAt: iso(start + remaining),
    renewableUntil: iso(start + limit),
  }
  const read = vi.fn<Handler>(() =>
    Date.parse(account.expiresAt) <= Date.now()
      ? refused(401, 'unauthenticated')
      : Response.json(account),
  )
  const renew = vi.fn<Handler>(() => {
    account.expiresAt = iso(
      Math.min(Date.now() + 8 * hour, Date.parse(account.renewableUntil)),
    )
    return Response.json(account)
  })
  vi.stubGlobal('fetch', (path: string, init: RequestInit) => {
    if (path === sessionPath && init.method === 'GET')
      return Promise.resolve(read(init))
    if (path === sessionPath + ':renew' && init.method === 'POST')
      return Promise.resolve(renew(init))
    throw new Error('Unexpected session request')
  })
  let released = Promise.resolve()
  function exclusive(task: () => Promise<void>) {
    const result = released.then(task)
    released = result.catch(() => undefined)
    return result
  }
  return { account, read, renew, exclusive, settle: () => released }
}

async function tab({ exclusive }: ReturnType<typeof origin>) {
  const calls = connectSession()
  const session = new Session({
    verify: calls.readSession,
    renew: calls.readSession,
  })
  await session.verify()
  let activity: (() => void) | undefined
  let change: (() => void) | undefined
  let visible = true
  const timers = new Set<ReturnType<typeof setTimeout>>()
  const warning = vi.fn()
  const host: RenewalHost = {
    visible: () => visible,
    exclusive,
    onActivity: (handler) => {
      activity = handler
      return () => {
        activity = undefined
      }
    },
    onVisibility: (handler) => {
      change = handler
      return () => {
        change = undefined
      }
    },
    onExpiryWarning: warning,
    after: (ms, task) => {
      const timer = setTimeout(() => {
        timers.delete(timer)
        task()
      }, ms)
      timers.add(timer)
      return () => {
        clearTimeout(timer)
        timers.delete(timer)
      }
    },
  }
  return {
    calls,
    session,
    warning,
    open: () => {
      startRenewal(session, calls, host)
    },
    work: () => {
      activity?.()
    },
    visible: (next: boolean) => {
      visible = next
      change?.()
    },
    detached: () => activity === undefined && change === undefined,
    timers: () => timers.size,
  }
}

it('extends once below half of eight hours with CSRF, keeping the open page and query scope', async () => {
  const server = origin(8 * hour)
  const page = await tab(server)
  const before = page.session.read()
  page.open()
  await vi.advanceTimersByTimeAsync(4 * hour)
  page.work()
  expect(server.renew).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await server.settle()
  expect(server.renew).toHaveBeenCalledOnce()
  const sent = server.renew.mock.calls[0]?.[0]
  expect(sent?.body).toBeNull()
  const headers = new Headers(sent?.headers)
  expect(headers.get('X-CSRF-Token')).toBe(member.csrfToken)
  expect(headers.has('Idempotency-Key')).toBe(false)
  expect(headers.has('Content-Type')).toBe(false)
  expect(page.session.read()).toBe(before)
  expect(page.calls.lifetime()?.expiresAt).toBe(Date.now() + 8 * hour)
  await vi.advanceTimersByTimeAsync(4 * hour + 1)
  expect(server.renew).toHaveBeenCalledOnce()
  page.work()
  await server.settle()
  expect(server.renew).toHaveBeenCalledTimes(2)
})

it('rechecks under the same lock so two active tabs send just one renewal', async () => {
  const server = origin(3 * hour)
  const left = await tab(server)
  const right = await tab(server)
  left.open()
  right.open()
  await server.settle()
  expect(server.renew).toHaveBeenCalledOnce()
  const end = start + 8 * hour
  expect(left.calls.lifetime()?.expiresAt).toBe(end)
  expect(right.calls.lifetime()?.expiresAt).toBe(end)
})

it('clears the timer while hidden and asks again on return', async () => {
  const server = origin(5 * hour)
  const page = await tab(server)
  page.open()
  expect(page.timers()).toBe(1)
  page.visible(false)
  expect(page.timers()).toBe(0)
  await vi.advanceTimersByTimeAsync(2 * hour)
  page.work()
  expect(server.read).toHaveBeenCalledOnce()
  expect(server.renew).not.toHaveBeenCalled()
  page.visible(true)
  await server.settle()
  expect(server.renew).toHaveBeenCalledOnce()
  expect(page.timers()).toBe(1)
  page.session.logout()
  expect(page.detached()).toBe(true)
  expect(page.timers()).toBe(0)
  expect(page.session.read()).toEqual({ state: 'anonymous', epoch: 2 })
})

it('warns when renewal fails near expiry and clears the warning after recovery', async () => {
  const server = origin(15 * minute)
  server.renew.mockResolvedValueOnce(refused(503, 'unavailable'))
  const page = await tab(server)
  page.open()
  await server.settle()
  expect(page.warning).toHaveBeenLastCalledWith(true)
  await vi.advanceTimersByTimeAsync(minute)
  await server.settle()
  expect(page.warning).toHaveBeenLastCalledWith(false)
  expect(page.calls.lifetime()?.expiresAt).toBe(Date.now() + 8 * hour)
})

it('stops at the hard limit, warns once and masks the expired session', async () => {
  const server = origin(2 * hour, 3 * hour)
  const page = await tab(server)
  page.open()
  await server.settle()
  expect(page.calls.lifetime()?.expiresAt).toBe(start + 3 * hour)
  await vi.advanceTimersByTimeAsync(2 * hour)
  page.visible(false)
  page.visible(true)
  page.work()
  expect(page.warning).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(hour)
  await server.settle()
  expect(server.renew).toHaveBeenCalledOnce()
  expect(page.session.read()).toMatchObject({
    state: 'anonymous',
    expired: true,
  })
  expect(page.detached()).toBe(true)
  expect(page.timers()).toBe(0)
})

it('drops the token and stops immediately on a refused renewal', async () => {
  const server = origin(hour)
  server.renew.mockReturnValueOnce(refused(401, 'unauthenticated'))
  const page = await tab(server)
  page.open()
  await server.settle()
  expect(page.session.read()).toMatchObject({
    state: 'anonymous',
    expired: true,
  })
  expect(page.calls.token()).toBeUndefined()
  await vi.advanceTimersByTimeAsync(hour)
  expect(server.renew).toHaveBeenCalledOnce()
})

it('checks the server before ending a session when the local clock runs ahead', async () => {
  const server = origin(hour, hour)
  const page = await tab(server)
  page.open()
  server.read.mockReturnValueOnce(Response.json(server.account))
  await vi.advanceTimersByTimeAsync(hour)
  await server.settle()
  expect(page.session.read().state).toBe('authenticated')
  expect(server.renew).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(minute)
  await server.settle()
  expect(page.session.read().state).toBe('anonymous')
})

it('preserves work through a temporary outage and spaces retries apart', async () => {
  const server = origin(hour)
  const page = await tab(server)
  const before = page.session.read()
  server.read.mockReturnValueOnce(refused(503, 'unavailable'))
  server.renew.mockReturnValueOnce(refused(503, 'unavailable'))
  page.open()
  await server.settle()
  page.work()
  await vi.advanceTimersByTimeAsync(minute - 1)
  expect(server.read).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(1)
  await server.settle()
  expect(page.session.read()).toBe(before)
  expect(page.calls.token()).toBe(member.csrfToken)
  await vi.advanceTimersByTimeAsync(minute)
  await server.settle()
  expect(server.renew).toHaveBeenCalledTimes(2)
  expect(page.calls.lifetime()?.expiresAt).toBe(Date.now() + 8 * hour)
})

it('does not renew on behalf of a different principal found by the check', async () => {
  const server = origin(hour)
  const page = await tab(server)
  const before = page.session.read()
  server.account.memberId = 'other'
  server.account.csrfToken = 'another'
  page.open()
  await server.settle()
  expect(page.session.read().epoch).toBeGreaterThan(before.epoch)
  expect(page.detached()).toBe(true)
  expect(server.renew).not.toHaveBeenCalled()
})

it('reads a replaced cookie after a CSRF refusal without replaying the write', async () => {
  const server = origin(hour)
  const page = await tab(server)
  server.renew.mockImplementationOnce(() => {
    server.account.csrfToken = 'replaced'
    server.account.expiresAt = iso(start + 8 * hour)
    return refused(403, 'csrf_token_required')
  })
  page.open()
  await server.settle()
  expect(page.session.read().state).toBe('authenticated')
  expect(page.calls.token()).toBe('replaced')
  expect(server.renew).toHaveBeenCalledOnce()
})

it('lets the password change replace an in-flight renewal, ignoring a late rejection', async () => {
  const server = origin(hour)
  const page = await tab(server)
  let reply!: (response: Response) => void
  const sent = new Promise<void>((resolve) => {
    server.renew.mockImplementationOnce(
      () =>
        new Promise<Response>((finish) => {
          reply = finish
          resolve()
        }),
    )
  })
  page.open()
  await sent
  server.account.csrfToken = 'replacement'
  server.account.expiresAt = iso(start + 8 * hour)
  await page.session.renew('passwordChanged')
  expect(server.renew.mock.calls[0]?.[0].signal?.aborted).toBe(true)
  reply(refused(401, 'unauthenticated'))
  await server.settle()
  expect(page.session.read().state).toBe('authenticated')
  expect(page.calls.token()).toBe('replacement')
  expect(page.calls.lifetime()?.expiresAt).toBe(start + 8 * hour)
})

it('rejects an inconsistent renewal without replacing the current credentials', async () => {
  const server = origin(hour)
  const { calls } = await tab(server)
  const { signal } = new AbortController()
  const before = calls.lifetime()
  for (const invalid of [
    { csrfToken: 'rotated' },
    { renewableUntil: 'not a date' },
    { renewableUntil: iso(start + 9 * 24 * hour) },
    { expiresAt: iso(start + 8 * 24 * hour) },
  ]) {
    server.renew.mockReturnValueOnce(
      Response.json({ ...server.account, ...invalid }),
    )
    await expect(calls.renewSession(signal)).rejects.toThrow()
    expect(calls.token()).toBe(member.csrfToken)
    expect(calls.lifetime()).toBe(before)
  }
})
