import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'

type FocusedRow = { readonly id: string; readonly index: number }

// Moves focus to the next row's action (or previous, or the list region) when the focused row leaves,
// or to the action that is left in the row when the others go with the right to edit.
export function useRowFocus(ids: readonly string[], editable = true) {
  const list = useRef<HTMLUListElement>(null)
  const empty = useRef<HTMLElement>(null)
  const [targets] = useState(() => new Map<string, HTMLButtonElement>())
  const [focused, setFocused] = useState<FocusedRow | null>(null)
  const [lost, setLost] = useState<{ readonly index: number } | null>(null)
  const [wasEditable, setWasEditable] = useState(editable)
  if (editable !== wasEditable) {
    setWasEditable(editable)
    if (focused !== null && !editable) {
      setFocused(null)
      setLost({ index: focused.index })
    }
  }
  const current = focused === null ? -1 : ids.indexOf(focused.id)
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
