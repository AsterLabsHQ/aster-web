import { useMemo, useState } from 'react'

export function usePartFocus<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null)
  const ref = useMemo(() => ({ current: node }), [node])
  function focus(focusVisible = true) {
    node?.focus({ preventScroll: true, focusVisible })
  }
  return { ref, node, attach: setNode, focus }
}

export function useListFocus() {
  return usePartFocus<HTMLElement>()
}

export function useHandleFocus() {
  return usePartFocus<HTMLDivElement>()
}
