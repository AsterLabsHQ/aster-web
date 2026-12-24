import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

type FocusedRow = { readonly id: string; readonly index: number }

// Moves focus to the next row's action (or previous, or the list region) when the focused row leaves.
export function useRowFocus(ids: readonly string[], active = true) {
  const list = useRef<HTMLUListElement>(null)
  const empty = useRef<HTMLElement>(null)
  const [targets] = useState(() => new Map<string, HTMLButtonElement>())
  const [focused, setFocused] = useState<FocusedRow | null>(null)
  const [lost, setLost] = useState<{ readonly index: number } | null>(null)
  const current = focused !== null && active ? ids.indexOf(focused.id) : -1
  if (focused !== null && current !== focused.index) {
    setFocused(current >= 0 ? { id: focused.id, index: current } : null)
    if (current < 0) setLost({ index: focused.index })
  }
  const restore = useEffectEvent((index: number) => {
    const next = ids.at(Math.min(index, ids.length - 1))
    const target = next === undefined ? undefined : targets.get(next)
    ;(target ?? list.current ?? empty.current)?.focus({ preventScroll: true })
  })
  useLayoutEffect(() => {
    if (lost !== null) restore(lost.index)
  }, [lost])
  return {
    list,
    empty,
    attach: (id: string) => (element: HTMLButtonElement | null) => {
      if (element) targets.set(id, element)
      else targets.delete(id)
    },
    enter: (id: string, index: number) => () => {
      setFocused({ id, index })
    },
    leave: (id: string) => () => {
      setFocused((prev) => (prev?.id === id ? null : prev))
    },
  }
}
