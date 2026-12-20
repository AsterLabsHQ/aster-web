import { useEffectEvent, useLayoutEffect, useState } from 'react'

function afterPause(deliver: () => void) {
  const timer = setTimeout(deliver, 300)
  return () => {
    clearTimeout(timer)
  }
}

export function useDelayedBusy(busy: boolean) {
  const [visible, show] = useState(false)
  if (!busy && visible) show(false)
  useLayoutEffect(() => {
    if (busy)
      return afterPause(() => {
        show(true)
      })
  }, [busy])
  return visible
}

// A controlled parent may echo an older submission after the next edit.
export function usePendingValue<T>(value: T, identify: (value: T) => string) {
  const key = identify(value)
  const [state, setState] = useState<{
    observed: string
    pending: readonly string[]
    current: T
  }>({ observed: key, pending: [], current: value })
  const changed = state.observed !== key
  const index = changed ? state.pending.indexOf(key) : -1
  const external = changed && index === -1
  if (changed) {
    setState({
      observed: key,
      pending: external ? [] : state.pending.toSpliced(index, 1),
      current: external ? value : state.current,
    })
  }
  function send(next: T) {
    const id = identify(next)
    setState((previous) => ({
      ...previous,
      current: next,
      pending: [...previous.pending, id],
    }))
  }
  return { current: external ? value : state.current, external, send }
}

export function useDelayedValue({
  value,
  onValueChange,
  commitOnClose = false,
}: {
  value: string
  onValueChange: (value: string) => void
  commitOnClose?: boolean | undefined
}) {
  const { current, external, send } = usePendingValue(value, (text) => text)
  const [text, setText] = useState(value)
  const [composing, setComposing] = useState(false)
  if (external) {
    setText(value)
    setComposing(false)
  }
  function publish(next: string) {
    if (next === current) return
    send(next)
    onValueChange(next)
  }
  function flush() {
    if (!composing) publish(text)
  }
  // A caller can replace the handler while a request is pending.
  const deliver = useEffectEvent(flush)
  useLayoutEffect(() => {
    if (text === current || composing) return
    if (commitOnClose) {
      deliver()
      return
    }
    return afterPause(deliver)
  }, [text, current, composing, commitOnClose])
  function clear() {
    setText('')
    publish('')
  }
  function start() {
    setComposing(true)
  }
  function end() {
    setComposing(false)
  }
  return { text, composing, start, end, change: setText, flush, clear }
}
