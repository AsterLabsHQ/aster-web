import { useEffectEvent, useLayoutEffect } from 'react'

export function useTimelineScroll(
  viewport: HTMLElement | null,
  x: number | undefined,
  scroll: (delta: number) => boolean,
) {
  const advance = useEffectEvent(scroll)
  useLayoutEffect(() => {
    if (!viewport || x === undefined) return
    const rect = viewport.getBoundingClientRect()
    const edge = (rect.right - rect.left) / 10
    if (edge <= 0) return
    const left = x - rect.left
    const right = rect.right - x
    const distance = Math.min(left, right)
    if (distance >= edge) return
    const speed = (left < right ? -1 : 1) * (1 - Math.max(0, distance) / edge)
    let previous: number | undefined
    function frame(now: number) {
      const elapsed =
        previous === undefined ? 1000 / 60 : Math.min(40, now - previous)
      previous = now
      if (advance(Math.sign(speed) * Math.max(1, Math.abs(speed) * elapsed)))
        handle = requestAnimationFrame(frame)
    }
    let handle = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(handle)
    }
  }, [viewport, x])
}
