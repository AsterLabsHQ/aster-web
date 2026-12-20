import { useLayoutEffect, useRef, useState, type FocusEvent } from 'react'

export function usePanelFocus() {
  const heading = useRef<HTMLHeadingElement>(null)
  const [focused, setFocused] = useState<HTMLElement | null>(null)
  function enter(event: FocusEvent<HTMLElement>) {
    setFocused(event.target)
  }
  function leave() {
    setFocused(null)
  }
  useLayoutEffect(() => {
    if (focused && !focused.isConnected) heading.current?.focus()
  })
  return { heading, enter, leave }
}
