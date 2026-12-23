import { createContext, type RefObject } from 'react'

// The attribute stands on the frame, for the pane that has the focus.
export const chartFrame = createContext<{
  readonly frame: RefObject<HTMLDivElement | null>
  readonly pane: HTMLElement | null
} | null>(null)

// Portals keep their React owner but sit outside its CSS focus scope.
export function markPaneFocus(element: HTMLElement | null, focused: boolean) {
  element?.toggleAttribute('data-pane-focused', focused)
}
