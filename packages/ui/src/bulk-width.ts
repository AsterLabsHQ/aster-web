export function watchWidth(
  element: HTMLDivElement,
  deliver: (width: number) => void,
) {
  function measure() {
    const rect = element.getBoundingClientRect()
    deliver(rect.width)
  }
  measure()
  const observer = new ResizeObserver(measure)
  observer.observe(element)
  return () => {
    observer.disconnect()
  }
}
