export function watchMessages() {
  const listeners = new Map<Element, () => void>()
  function measure(entries: ResizeObserverEntry[]) {
    for (const entry of entries) listeners.get(entry.target)?.()
  }
  const observer = new ResizeObserver(measure)
  return function watch(
    element: HTMLElement,
    listener: () => void,
    initial = true,
  ) {
    listeners.set(element, listener)
    observer.observe(element)
    if (initial) listener()
    return () => {
      listeners.delete(element)
      observer.unobserve(element)
    }
  }
}
