import { useLayoutEffect, useSyncExternalStore, type ReactNode } from 'react'
import { useEdgeScroll } from '@aster/ui'
import {
  scheduleDrag,
  type ScheduleDrag,
  type ScheduleDragEvent,
} from './schedule'

type Pointer = { pointerId: number; x: number; y: number; offset: number }
type DragSnapshot = { drag: ScheduleDrag; pointer: Pointer | undefined }
const idle: DragSnapshot = { drag: null, pointer: undefined }

// Only the active item and its dependency layer need pointer updates.
export function createScheduleSession() {
  let snapshot = idle
  const listeners = new Set<() => void>()
  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  function send(event: ScheduleDragEvent) {
    const before = snapshot.drag
    const { state, change } = scheduleDrag(before, event)
    if (
      state !== before ||
      (event.type === 'move' &&
        state?.draft &&
        state.pointerId === event.pointerId)
    ) {
      snapshot =
        state && event.type !== 'cancel'
          ? { drag: state, pointer: event }
          : idle
      for (const notify of listeners) notify()
    }
    return change
  }
  return { subscribe, read: () => snapshot, send }
}
export type ScheduleSession = ReturnType<typeof createScheduleSession>
const inactive = () => () => undefined
const resting = () => idle
export function useScheduleSnapshot(session: ScheduleSession | undefined) {
  return useSyncExternalStore(
    session?.subscribe ?? inactive,
    session?.read ?? resting,
  )
}

export function ScheduleItem({
  session,
  viewport,
  width,
  scroll,
  paint,
}: {
  session: ScheduleSession | undefined
  viewport: HTMLElement | null
  width: number
  scroll: (delta: number) => boolean
  paint: (state: DragSnapshot) => ReactNode
}) {
  const snapshot = useScheduleSnapshot(session)
  const x = snapshot.drag?.draft ? snapshot.pointer?.x : undefined
  const { move, stop } = useEdgeScroll(
    viewport,
    { left: 0, top: 0, width, height: 0 },
    (delta) => delta === 0 || scroll(delta),
  )
  useLayoutEffect(() => {
    if (viewport && width > 0 && x !== undefined) move(x, 0)
    else stop()
  }, [viewport, width, x, move, stop])
  return paint(snapshot)
}
