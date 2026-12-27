import type { GridSelection } from '@aster/grid'
import { useMessages } from '@aster/i18n/bulk'
import { ResourceOwner, type CancellationSignal } from '@aster/platform'
import { useToast, type BulkAction } from '@aster/ui'
import { useEffect, useEffectEvent, useState } from 'react'
import type { RecordRow } from '../record/api'
import { reasonMessage } from './reason'
import { fixedSelection } from './model'
import type { BatchSelection } from './api'

export type SelectionRules = {
  readonly busyText: string | undefined
  readonly reselect: readonly string[] | undefined
  readonly consumed: () => void
  readonly refresh: () => Promise<unknown>
  readonly read: (
    selection: GridSelection,
    current: () => boolean,
  ) => Promise<readonly RecordRow[]>
  readonly pin: (signal: CancellationSignal) => Promise<BatchSelection | string>
  readonly viewRevision: string | undefined
  readonly configRevision: number | undefined
  readonly actions: (
    rows: readonly RecordRow[],
    clear: (ids: readonly string[]) => void,
  ) => BulkAction[]
}
type Fixed = {
  readonly revisions: ReadonlyMap<string, string>
  readonly configRevision: number
}
type Pick = {
  selection: GridSelection
  fixed?: Fixed | undefined
  previous?: GridSelection | undefined
}
type Loaded = {
  pick: Pick
  revision: string | number | undefined
  rows: readonly RecordRow[] | undefined
}

function explicit(ids: Iterable<string>): GridSelection {
  return { mode: 'some', ids: new Set(ids) }
}

export function usePicked(
  key: string,
  total: number,
  revision: string | number | undefined,
  rules: SelectionRules | undefined,
) {
  const t = useMessages()
  const toast = useToast()
  const [shown, setShown] = useState(key)
  const [pick, setPick] = useState<Pick>(() => ({ selection: explicit([]) }))
  const [request, setRequest] = useState<readonly string[]>()
  const [loaded, setLoaded] = useState<Loaded>()
  const [checking, check] = useState(false)
  const { selection, fixed } = pick
  if (shown !== key) {
    setShown(key)
    if (selection.mode === 'all' || fixed) setPick({ selection: explicit([]) })
  }
  if (rules?.reselect !== request) {
    setRequest(rules?.reselect)
    if (rules?.reselect) setPick({ selection: explicit(rules.reselect) })
  }
  const consume = useEffectEvent(() => {
    rules?.consumed()
  })
  useEffect(() => {
    if (request) consume()
  }, [request])
  const pin = useEffectEvent((signal: CancellationSignal) => rules?.pin(signal))
  const pinned = useEffectEvent((result: BatchSelection | string) => {
    if (!rules) return
    const snapshot =
      typeof result === 'string'
        ? reasonMessage(result)
        : fixedSelection(result, total, rules.viewRevision)
    if (typeof snapshot === 'string' || typeof result === 'string') {
      toast.show({
        tone: 'destructive',
        title: t(typeof snapshot === 'string' ? snapshot : 'bulkReadFailed'),
      })
      setPick((current) =>
        current.selection.mode === 'all'
          ? {
              selection: current.previous ?? explicit([]),
              fixed: current.fixed,
            }
          : current,
      )
      return
    }
    setPick((current) => {
      if (current.selection.mode !== 'all') return current
      const { except } = current.selection
      return {
        selection: explicit(
          [...snapshot.keys()].filter((id) => !except.has(id)),
        ),
        fixed: { revisions: snapshot, configRevision: result.configRevision },
      }
    })
  })
  const all = rules !== undefined && selection.mode === 'all'
  useEffect(() => {
    if (!all) return
    const owner = new ResourceOwner()
    void pin(owner.signal)?.then((result) => {
      if (!owner.signal.aborted) pinned(result)
    })
    return () => {
      owner.dispose()
    }
  }, [key, all])
  const read = useEffectEvent((current: () => boolean) =>
    rules?.read(selection, current),
  )
  const pending =
    rules !== undefined &&
    selection.mode === 'some' &&
    selection.ids.size > 0 &&
    selection.ids.size <= 5000
  useEffect(() => {
    if (!pending) return
    let current = true
    function finish(rows: readonly RecordRow[] | undefined) {
      if (current) setLoaded({ pick, revision, rows })
    }
    void read(() => current)?.then(finish, () => {
      finish(undefined)
    })
    return () => {
      current = false
    }
  }, [pending, pick, revision, key])
  if (!pending && loaded) setLoaded(undefined)
  const ready = loaded?.pick === pick && loaded.revision === revision
  const rows = ready ? loaded.rows : undefined
  const stale =
    fixed !== undefined &&
    (fixed.configRevision !== rules?.configRevision ||
      rows?.some(
        (row) =>
          fixed.revisions.has(row.id) &&
          fixed.revisions.get(row.id) !== row.revision,
      ) === true)
  const busy = checking || all || (pending && !ready)
  const count =
    selection.mode === 'all'
      ? total - selection.except.size
      : selection.ids.size
  function clear(ids: readonly string[]) {
    const saved = new Set(ids)
    setPick((current) =>
      current === pick && selection.mode === 'some'
        ? {
            selection: explicit(
              [...selection.ids].filter((id) => !saved.has(id)),
            ),
          }
        : current,
    )
  }
  function change(next: GridSelection) {
    setPick((current) =>
      next.mode === 'all'
        ? {
            selection: next,
            previous:
              current.selection.mode === 'all'
                ? current.previous
                : current.selection,
            fixed: current.fixed,
          }
        : {
            selection: next,
            fixed: next.ids.size > 0 ? current.fixed : undefined,
          },
    )
  }
  function actions(): BulkAction[] {
    if (!rules || busy || !count) return []
    if (!rows || stale || count > 5000)
      return [
        {
          id: 'refresh',
          icon: 'RefreshCw',
          label: t('bulkRetrySelection'),
          disabledReason: count > 5000 ? t('bulkTooMany') : undefined,
          onSelect: () => {
            check(true)
            void rules.refresh().then(
              () => {
                check(false)
                setPick((current) =>
                  current === pick ? { selection } : current,
                )
              },
              () => {
                check(false)
                toast.show({ tone: 'destructive', title: t('bulkReadFailed') })
              },
            )
          },
        },
      ]
    return rules.actions(rows, clear)
  }
  return {
    selection,
    onSelectionChange: change,
    clearIfCurrent: () => {
      setPick((current) =>
        current === pick ? { selection: explicit([]) } : current,
      )
    },
    actions: actions(),
    busyText: rules?.busyText ?? (busy ? t('bulkChecking') : undefined),
    countText:
      rules && count > 0 && !busy && (!rows || stale)
        ? t(
            stale
              ? 'bulkChangedElsewhere'
              : count > 5000
                ? 'bulkTooMany'
                : 'bulkReadFailed',
          )
        : undefined,
    all:
      fixed !== undefined &&
      count === total &&
      count === fixed.revisions.size &&
      selection.mode === 'some' &&
      [...selection.ids].every((id) => fixed.revisions.has(id)),
    more: t('bulkMoreActions'),
  }
}
