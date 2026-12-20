import { afterPause } from './paste-status'
import { createSearch } from '@aster/ui'
import { useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { setRows, type selectionInterval } from './row-selection'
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

export function useSelectionRange({
  selection,
  itemCount,
  resultKey,
  layoutRevision,
  onSelectionChange,
}: Pick<
  GridCommonProps<unknown>,
  'selection' | 'itemCount' | 'onSelectionChange'
> & {
  resultKey?: string | undefined
  layoutRevision?: string | number | undefined
}) {
  const [lookup] = useState(createRowLookup)
  const { cancel } = lookup
  const busy = useSyncExternalStore(lookup.subscribe, lookup.snapshot)
  useLayoutEffect(
    () => cancel,
    [cancel, selection, resultKey, layoutRevision, itemCount],
  )
  function change(next: typeof selection) {
    cancel()
    onSelectionChange(next)
  }
  function select(
    { start, end, ids }: ReturnType<typeof selectionInterval>,
    id: string,
    checked: boolean,
    request: GridCommonProps<unknown>['rowIds'],
  ) {
    function apply(matches: readonly string[]) {
      change(setRows(selection, matches, checked, itemCount))
    }
    if (ids) apply(ids)
    else lookup.load(request, start, end, id, apply)
  }
  return { busy, cancel, change, select }
}
