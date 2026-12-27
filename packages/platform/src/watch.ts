import {
  focusManager,
  onlineManager,
  timeoutManager,
  type QueryClient,
} from '@tanstack/react-query'
import { useCallback } from 'react'
import { useScope } from './query-scope'
import { ResourceOwner, type CancellationSignal } from './resource-owner'

// What follows an answer: the next question at once or after the usual time, another try
// after a failure, or no more questions.
export type Next = 'again' | 'later' | 'failed' | 'stop'

const usual = 5_000
const longest = 60_000

export type WatchHost = {
  // Whether somebody sees the page and there is a network.
  readonly awake: () => boolean
  readonly onWake: (wake: () => void) => () => void
  readonly after: (ms: number, task: () => void) => () => void
}

const browser: WatchHost = {
  awake: () => focusManager.isFocused() && onlineManager.isOnline(),
  onWake: (wake) => {
    const ends = [focusManager.subscribe(wake), onlineManager.subscribe(wake)]
    return () => {
      for (const end of ends) end()
    }
  },
  after: (ms, task) => {
    const timer = timeoutManager.setTimeout(task, ms)
    return () => {
      timeoutManager.clearTimeout(timer)
    }
  },
}

export type Ask<Listener> = (
  listeners: ReadonlySet<Listener>,
  signal: CancellationSignal,
) => Promise<Next>

// Asks again and again while somebody listens. It asks nothing for a page that nobody sees,
// and at once when somebody sees it again.
export function createWatch<Listener>(
  ask: Ask<Listener>,
  host: WatchHost = browser,
) {
  const owner = new ResourceOwner()
  const listeners = new Set<Listener>()
  let state: 'idle' | 'asking' | 'over' = 'idle'
  let failures = 0
  let cancel: (() => void) | undefined
  function wait(ms: number) {
    cancel?.()
    cancel = host.after(ms, run)
  }
  function decide(next: Next) {
    state = next === 'stop' ? 'over' : 'idle'
    failures = next === 'failed' ? failures + 1 : 0
    if (next === 'again') run()
    else if (next === 'later') wait(usual)
    else if (next === 'failed')
      wait(Math.min(longest, usual * 2 ** (failures - 1)))
  }
  function run() {
    cancel?.()
    cancel = undefined
    if (state !== 'idle' || owner.signal.aborted || !host.awake()) return
    state = 'asking'
    void owner.run(
      (signal) => ask(listeners, signal).catch(() => 'failed' as const),
      decide,
    )
  }
  owner.own(host.onWake(run))
  owner.own(() => {
    cancel?.()
  })
  return {
    // Tells how to leave, and whether that was the last one.
    join: (listener: Listener) => {
      listeners.add(listener)
      if (listeners.size === 1) run()
      return () => {
        listeners.delete(listener)
        if (listeners.size > 0) return false
        owner.dispose()
        return true
      }
    },
  }
}

const sessions = new WeakMap<QueryClient, Map<string, unknown>>()

// Everybody who watches the same thing in a session shares one watch. It ends with the last
// one who leaves.
export function useWatches() {
  const { client } = useScope()
  return useCallback(
    <Listener>(
      name: string,
      listener: Listener,
      createAsk: () => Ask<Listener>,
    ) => {
      const watches = sessions.get(client) ?? new Map<string, unknown>()
      sessions.set(client, watches)
      const watch = (watches.get(name) ??
        createWatch(createAsk())) as ReturnType<typeof createWatch<Listener>>
      watches.set(name, watch)
      const leave = watch.join(listener)
      return () => {
        if (leave()) watches.delete(name)
      }
    },
    [client],
  )
}
