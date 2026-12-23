import { createContext, type RefObject } from 'react'
import { cn } from './cn'

// The attribute stands on the frame, for the pane that has the focus.
export const chartFrame = createContext<{
  readonly frame: RefObject<HTMLDivElement | null>
  readonly pane: HTMLElement | null
} | null>(null)

// Portals keep their React owner but sit outside its CSS focus scope.
export function markPaneFocus(element: HTMLElement | null, focused: boolean) {
  element?.toggleAttribute('data-pane-focused', focused)
}

// A pane is taller than its scroller, so its own outline would run out of view.
// This one follows the visible part and sits above the headers, rows and pinned cells.
export function PaneFocusRing({
  underHeader = false,
}: {
  underHeader?: boolean
}) {
  return (
    <div
      aria-hidden="true"
      data-pane-focus={underHeader ? 'under-header' : ''}
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 z-sticky hidden peer-focus-visible:block',
        !underHeader && 'top-0',
      )}
    >
      <div
        data-chart-height=""
        className="sticky top-0 outline-2 -outline-offset-2 outline-ring"
      />
    </div>
  )
}
