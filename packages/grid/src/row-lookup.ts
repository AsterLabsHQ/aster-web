import { afterPause } from './paste-status'
import { createSearch } from './person-search'
import type { GridCommonProps } from './types'

export function createRowLookup() {
  let busy: string | undefined
  let abort: (() => void) | undefined
  const listeners = new Set<() => void>()
  function publish(id?: string) {
    if (busy === id) return
    busy = id
    for (const notify of listeners) notify()
  }
  function cancel() {
    abort?.()
    abort = undefined
    publish()
  }
  function load(
    rowIds: GridCommonProps<unknown>['rowIds'],
    start: number,
    end: number,
    id: string,
    apply: (ids: readonly string[]) => void,
  ) {
    cancel()
    const search = createSearch()
    const stop = afterPause(() => {
      publish(id)
    })
    abort = () => {
      stop()
      search.abort()
    }
    function finish() {
      if (search.signal.aborted) return false
      stop()
      abort = undefined
      publish()
      return true
    }
    void rowIds(start, end, search.signal).then((matches) => {
      if (finish()) apply(matches)
    }, finish)
  }
  return {
    load,
    cancel,
    snapshot: () => busy,
    subscribe: (notify: () => void) => {
      listeners.add(notify)
      return () => {
        listeners.delete(notify)
      }
    },
  }
}
