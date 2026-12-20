import { useLayoutEffect, useState } from 'react'
import { boardHold, positionBoardOverlay } from './board-drag'
import { BoardPicture, type BoardCardData } from './board-parts'
import { position } from './edge-scroll'
import { usePrefersReducedMotion } from './motion'

type Point = { x: number; y: number }

export function BoardReturn({
  card,
  selected,
  unassignedLabel,
  locate,
  widthRef,
}: {
  card: BoardCardData
  selected: boolean
  unassignedLabel: string
  locate: (start: boolean) => Point | undefined
  widthRef: (element: HTMLDivElement | null) => void
}) {
  const reduced = usePrefersReducedMotion()
  const [returning, setReturning] = useState(false)
  const [finished, setFinished] = useState(false)
  useLayoutEffect(() => {
    if (reduced) return
    return boardHold(() => {
      setFinished(true)
    })
  }, [reduced])
  if (finished || reduced) return null
  function start(element: HTMLDivElement | null) {
    if (!element) return
    const from = locate(true),
      to = locate(false)
    if (!from || !to) {
      setFinished(true)
      return
    }
    const point = returning ? to : from
    positionBoardOverlay(element, point.x, point.y)
    if (!returning) {
      // Measure the starting position so the browser can animate the return.
      position(element, from.x, from.y)
      setReturning(true)
    }
  }
  function size(element: HTMLDivElement | null) {
    widthRef(element)
    if (element) positionBoardOverlay(element, 0, 0)
  }
  return (
    <div
      ref={start}
      aria-hidden="true"
      className="pointer-events-none fixed top-0 left-0 z-popover translate-x-(--board-x) translate-y-(--board-y) motion-safe:transition-transform motion-safe:duration-base motion-safe:ease-enter"
    >
      <div
        className={
          returning
            ? 'opacity-0 motion-safe:transition-opacity motion-safe:duration-base motion-safe:ease-enter'
            : 'opacity-100'
        }
      >
        <BoardPicture
          ref={size}
          card={card}
          count={1}
          selected={selected}
          unassignedLabel={unassignedLabel}
          hint={undefined}
        />
      </div>
    </div>
  )
}
