import { useLayoutEffect, useRef, useState, type FocusEvent } from 'react'

function watchPanel(
  panel: HTMLElement,
  focused: HTMLElement,
  restore: () => void,
) {
  const doc = panel.ownerDocument
  function recover() {
    if (!focused.isConnected && doc.activeElement === doc.body) restore()
  }
  const observer = new MutationObserver(recover)
  observer.observe(panel, { childList: true, subtree: true })
  recover()
  return () => {
    observer.disconnect()
    // A removal blur can end the watch before the mutation is delivered.
    recover()
  }
}

export function usePanelFocus<T extends HTMLElement = HTMLHeadingElement>(
  preventScroll = false,
) {
  const target = useRef<T>(null)
  const [focus, setFocus] = useState<{
    panel: HTMLElement
    control: HTMLElement
  }>()
  function enter(event: FocusEvent<HTMLElement>) {
    // React also delivers focus events from portaled menus.
    if (!event.currentTarget.contains(event.target)) return
    setFocus(
      event.target === target.current
        ? undefined
        : { panel: event.currentTarget, control: event.target },
    )
  }
  function leave() {
    setFocus(undefined)
  }
  useLayoutEffect(() => {
    if (focus)
      return watchPanel(focus.panel, focus.control, () =>
        target.current?.focus(
          preventScroll ? { preventScroll: true } : undefined,
        ),
      )
  }, [focus, preventScroll])
  return { target, enter, leave }
}
