import { useEffect, useState } from 'react'
import type { Answer } from './query-scope'

// Code that loads when somebody needs it, such as a tab or an editor.
export type Deferred<Part> = {
  // What was shown before is there at once.
  readonly loaded: () => { readonly part: Part } | undefined
  readonly load: () => Promise<{ readonly part: Part }>
}

export function defer<Part>(bring: () => Promise<Part>): Deferred<Part> {
  let ready: { readonly part: Part } | undefined
  return {
    loaded: () => ready,
    load: async () => {
      ready = { part: await bring() }
      return ready
    },
  }
}

// Loads the part while it is on the screen. If that fails, a person can try again.
// Whoever shows another part in the same place gives it a key.
export function useDeferred<Part>(deferred: Deferred<Part>): Answer<Part> {
  const [ready, setReady] = useState(() => deferred.loaded())
  const [attempt, setAttempt] = useState(1)
  const [failed, setFailed] = useState(0)
  const waiting = ready === undefined && failed < attempt
  useEffect(() => {
    if (!waiting) return
    let active = true
    deferred.load().then(
      (next) => {
        if (active) setReady(next)
      },
      () => {
        if (active) setFailed(attempt)
      },
    )
    return () => {
      active = false
    }
  }, [deferred, waiting, attempt])
  if (ready) return { state: 'ready', value: ready.part }
  if (waiting) return { state: 'loading' }
  return {
    state: 'failed',
    onRetry: () => {
      setAttempt(attempt + 1)
    },
  }
}
