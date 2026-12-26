import { createContext, type PointerEvent } from 'react'
import type { BoardCardData } from './board-data'

export type BoardGesture = {
  down: (
    event: PointerEvent<HTMLElement>,
    card: BoardCardData,
    offset: { x: number; y: number },
    columnId: string | undefined,
  ) => void
  move: (event: PointerEvent<HTMLElement>) => void
  end: (event: PointerEvent<HTMLElement>) => void
  touching: () => boolean
  context: (card: BoardCardData, columnId: string | undefined) => void
  refresh: () => void
  cancel: () => void
}

export function captureBoard(viewport: HTMLElement, pointer: number) {
  viewport.setPointerCapture(pointer)
  return () => {
    if (viewport.hasPointerCapture(pointer))
      viewport.releasePointerCapture(pointer)
  }
}

// Keep a fresh handler without subscribing each card to the whole board.
export function createActions() {
  let gesture: BoardGesture | undefined
  return {
    bind(next: BoardGesture | undefined) {
      gesture = next
    },
    get: () => gesture,
  }
}

export const actions = createContext<ReturnType<typeof createActions> | null>(
  null,
)

export const cardColumn = createContext<string | undefined>(undefined)
