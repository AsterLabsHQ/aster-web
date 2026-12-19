import type { Popover } from '@base-ui/react/popover'
import type { Tooltip } from '@base-ui/react/tooltip'
import { createContext, useContext, useState, type PointerEvent } from 'react'

// An embedded grid's scroll owner is outside the grid frame.
export const hoverScrollContext = createContext(false)

export function useHoverGuard() {
  const ancestorScrolled = useContext(hoverScrollContext)
  const [localScroll, setLocalScroll] = useState(false)
  const scrolled = ancestorScrolled || localScroll

  function dismissHover() {
    setLocalScroll(true)
  }

  // A stationary pointer can receive another move when its target scrolls.
  function onPointerMove({ movementX, movementY }: PointerEvent) {
    if (Math.abs(movementX) > 0 || Math.abs(movementY) > 0)
      setLocalScroll(false)
  }

  // A delayed hover can finish after the anchor has already moved.
  function cancelStaleHover(
    isOpen: boolean,
    details: Popover.Root.ChangeEventDetails | Tooltip.Root.ChangeEventDetails,
  ) {
    if (!isOpen || details.reason !== 'trigger-hover' || !scrolled) return false
    details.cancel()
    return true
  }

  return { scrolled, dismissHover, onPointerMove, cancelStaleHover }
}
