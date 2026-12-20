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

export function useDelayedValue({
  value,
  onValueChange,
  commitOnClose = false,
}: {
  value: string
  onValueChange: (value: string) => void
  commitOnClose?: boolean | undefined
}) {
  const [source, setSource] = useState(value)
  const [text, setText] = useState(value)
  const [composing, setComposing] = useState(false)
  if (value !== source) {
    setSource(value)
    setText(value)
    setComposing(false)
  }
  function flush() {
    if (!composing && text !== value) onValueChange(text)
  }
  // A caller can replace the handler while a request is pending.
  const deliver = useEffectEvent(flush)
  useLayoutEffect(() => {
    if (text === value || composing) return
    if (commitOnClose) {
      deliver()
      return
    }
    return afterPause(deliver)
  }, [text, value, composing, commitOnClose])
  function clear() {
    setText('')
    if (value !== '') onValueChange('')
  }
  function start() {
    setComposing(true)
  }
  function end() {
    setComposing(false)
  }
  return { text, composing, start, end, change: setText, flush, clear }
}
