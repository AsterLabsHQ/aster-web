import { useLayoutEffect, useState } from 'react'

type Bounds = { left: number; top: number; width: number; height: number }
type Scroll = (dx: number, dy: number, x: number, y: number) => boolean

function nextFrame(tick: FrameRequestCallback) {
  const frame = requestAnimationFrame(tick)
  return () => {
    cancelAnimationFrame(frame)
  }
}

function velocity(offset: number, size: number) {
  if (size <= 0) return 0
  const distance = Math.min(offset, size - offset)
  const pressure = Math.max(0, 1 - Math.max(0, distance) / (size / 12))
  return Math.sign(offset - size / 2) * pressure * size
}

// A subpixel step can round to zero before the scroll limit.
function step(speed: number, seconds: number) {
  if (seconds === 0) return 0
  return Math.sign(speed) * Math.max(1, Math.abs(speed) * seconds)
}

export function position(
  viewport: HTMLElement,
  clientX: number,
  clientY: number,
) {
  const rect = viewport.getBoundingClientRect()
  return { x: clientX - rect.left, y: clientY - rect.top }
}

function createScroller() {
  let clientX = 0
  let clientY = 0
  let previous: number | undefined
  let pending: (() => void) | undefined
  let sample: ((seconds: number) => boolean) | undefined

  function stop() {
    pending?.()
    pending = undefined
    previous = undefined
  }

  function tick(time: number) {
    const seconds =
      previous === undefined ? 0 : Math.min(time - previous, 50) / 1000
    previous = time
    if (sample?.(seconds) === true && pending) pending = nextFrame(tick)
    else stop()
  }

  function move(x: number, y: number) {
    clientX = x
    clientY = y
    if (sample?.(0) !== true) stop()
    else pending ??= nextFrame(tick)
  }

  function bind(viewport: HTMLElement, bounds: Bounds, scroll: Scroll) {
    sample = (seconds) => {
      const { x, y } = position(viewport, clientX, clientY)
      const vx = velocity(x - bounds.left, bounds.width)
      const vy = velocity(y - bounds.top, bounds.height)
      return (
        scroll(step(vx, seconds), step(vy, seconds), x, y) &&
        (vx !== 0 || vy !== 0)
      )
    }
  }
  return { move, stop, bind }
}

export function useEdgeScroll(
  viewport: HTMLElement | null,
  bounds: Bounds,
  scroll: Scroll,
) {
  const [scroller] = useState(createScroller)
  useLayoutEffect(() => scroller.stop, [viewport, scroller])
  useLayoutEffect(() => {
    if (viewport) scroller.bind(viewport, bounds, scroll)
  }, [viewport, scroller, bounds, scroll])
  return { move: scroller.move, stop: scroller.stop }
}
