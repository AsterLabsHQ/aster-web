import { useState } from 'react'
import type { WindowItem } from './window'

export function useMountedRows<Row>(
  items: readonly WindowItem[],
  count: number,
  getRow: (index: number) => Row | undefined,
  resultKey: string | undefined,
  layoutRevision: string | number | undefined,
  active: number,
): ReadonlyMap<number, Row | undefined> {
  function collect(previous?: ReadonlyMap<number, Row | undefined>) {
    const rows = new Map<number, Row | undefined>()
    function include(index: number) {
      if (index < 0 || index >= count || rows.has(index)) return
      rows.set(
        index,
        previous?.has(index) === true ? previous.get(index) : getRow(index),
      )
    }
    for (const item of items) include(item.index)
    // Focus can move before the virtualizer retains the new anchor.
    include(active)
    return { items, count, getRow, resultKey, layoutRevision, active, rows }
  }
  const [mounted, setMounted] = useState(() => collect())
  const changed =
    mounted.getRow !== getRow ||
    mounted.resultKey !== resultKey ||
    mounted.count !== count ||
    mounted.layoutRevision !== layoutRevision
  if (changed || mounted.items !== items || mounted.active !== active) {
    const next = collect(changed ? undefined : mounted.rows)
    setMounted(next)
    return next.rows
  }
  return mounted.rows
}
