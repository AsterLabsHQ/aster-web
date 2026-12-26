import type { Session, SessionAdapter } from './index'

type Lifetime = {
  readonly expiresAt: number
  readonly renewableUntil: number
}

type RenewalApi = {
  readonly lifetime: () => Lifetime | undefined
  readonly checkSession: SessionAdapter['verify']
  readonly renewSession: SessionAdapter['renew']
}

export type RenewalHost = {
  visible(): boolean
  onVisibility(change: () => void): () => void
  onActivity(active: () => void): () => void
  after(ms: number, task: () => void): () => void
  exclusive(task: () => Promise<void>): Promise<void>
  onExpiryWarning?(expiring: boolean): void
}

const minute = 60_000
const hour = 60 * minute

// Each renewal buys eight hours, up to the server's absolute deadline.
export function scheduleRenewal(
  session: Session,
  api: RenewalApi,
  host: RenewalHost,
) {
  const owner = session.read()
  if (owner.state !== 'authenticated') return
  const { resources } = owner
  const visible = () => !resources.signal.aborted && host.visible()
  let lastActivity = Date.now()
  let observed: Lifetime | undefined
  let warned = false
  let failed = false
  let cancel: (() => void) | undefined
  let busy = false
  let retryAt = 0
  let verifyAt = 0
  const active = (now: number) => now - lastActivity < 5 * minute

  // Idle pages only check for expiry. Activity brings the next check forward.
  function due({ expiresAt, renewableUntil }: Lifetime, now: number) {
    if (expiresAt <= now) return Math.max(expiresAt, verifyAt)
    if (expiresAt === renewableUntil || !active(now)) return expiresAt
    const half = expiresAt - 4 * hour + 1
    return Math.min(expiresAt, Math.max(half, retryAt))
  }

  async function check() {
    const previous = api.lifetime()
    const start = Date.now()
    if (!visible() || !previous || due(previous, start) > start) return
    // Re-read inside the lock. Another tab may have extended or replaced the cookie.
    await session.maintain(api.checkSession)
    const latest = api.lifetime()
    const now = Date.now()
    if (!visible() || !latest) return
    if (latest.expiresAt <= now) {
      // A fast client clock is not proof of expiry. The server still accepted the cookie.
      verifyAt = now + minute
      return
    }
    if (due(latest, now) <= now) await session.maintain(api.renewSession)
  }

  async function run() {
    busy = true
    try {
      await host.exclusive(check)
      failed = false
    } catch {
      failed = true
      // A temporary failure cannot end a valid session. Once time is up we must mask it.
      const latest = api.lifetime()
      if (visible() && latest && latest.expiresAt <= Date.now()) session.lock()
    }
    busy = false
    retryAt = Date.now() + minute
    schedule()
  }

  function stop() {
    cancel?.()
    cancel = undefined
  }
  function schedule() {
    stop()
    if (!visible() || busy) return
    const time = api.lifetime()
    observed = time
    if (!time) return
    const now = Date.now()
    const { expiresAt } = time
    let next = due(time, now)
    const atRisk = expiresAt === time.renewableUntil || failed
    const warn = atRisk && now >= expiresAt - hour
    if (atRisk && !warn) next = Math.min(next, expiresAt - hour)
    if (warned !== warn) {
      warned = warn
      host.onExpiryWarning?.(warn)
    }
    if (next <= now) void run()
    else cancel = host.after(Math.min(next - now, 8 * hour), schedule)
  }

  resources.own(stop)
  resources.own(
    host.onVisibility(() => {
      if (visible()) lastActivity = Date.now()
      schedule()
    }),
  )
  resources.own(
    host.onActivity(() => {
      if (!visible()) return
      const now = Date.now()
      const idle = !active(now)
      lastActivity = now
      if (idle || observed !== api.lifetime()) schedule()
    }),
  )
  schedule()
}
