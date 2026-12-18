import { useEffect } from 'react'

const LINE_PX = 16
const PAGE_PX = 400

function normalizeDelta(delta: number, mode: number): number {
  if (mode === 1) return delta * LINE_PX
  if (mode === 2) return delta * PAGE_PX
  return delta
}

export function horizontalWheelDelta(event: {
  readonly deltaX: number
  readonly deltaY: number
  readonly deltaMode: number
  readonly shiftKey: boolean
  readonly ctrlKey: boolean
  readonly metaKey: boolean
}): number {
  if (event.ctrlKey || event.metaKey) return 0
  if (event.deltaX !== 0) return normalizeDelta(event.deltaX, event.deltaMode)
  if (event.shiftKey && event.deltaY !== 0)
    return normalizeDelta(event.deltaY, event.deltaMode)
  return 0
}

function attachHorizontalPanBridge(
  surface: HTMLElement,
  strip: HTMLElement,
): () => void {
  function onWheel(event: WheelEvent) {
    const delta = horizontalWheelDelta(event)
    if (delta === 0) return
    strip.scrollLeft += delta
  }
  surface.addEventListener('wheel', onWheel, { passive: true })
  return () => {
    surface.removeEventListener('wheel', onWheel)
  }
}

export function useHorizontalPanBridge(
  surface: HTMLElement | null,
  strip: HTMLElement | null,
  enabled = true,
) {
  useEffect(() => {
    if (!enabled || surface === null || strip === null) return
    return attachHorizontalPanBridge(surface, strip)
  }, [surface, strip, enabled])
}
