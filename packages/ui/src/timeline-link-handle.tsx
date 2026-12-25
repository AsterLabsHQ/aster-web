import { Button as BaseButton } from '@base-ui/react/button'
import type { PointerEvent, Ref } from 'react'
import { cn } from './cn'

export type HandleActions = {
  move: (id: number, x: number, y: number) => void
  drop: (id: number, x: number, y: number) => void
  cancel: (id: number) => void
}

export type LinkRole = 'source' | 'target' | 'blocked'

export type StartLink = (id: number, x: number, y: number) => void

export function LinkHandle({
  actions,
  start,
  role,
  ref,
}: {
  actions: HandleActions
  start: StartLink
  role: LinkRole | undefined
  ref: Ref<HTMLSpanElement>
}) {
  function press(event: PointerEvent<HTMLElement>) {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      (event.pointerType !== 'mouse' && event.pointerType !== 'pen')
    )
      return
    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true, focusVisible: false })
    event.currentTarget.setPointerCapture(event.pointerId)
    start(event.pointerId, event.clientX, event.clientY)
  }
  function move(event: PointerEvent<HTMLElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    event.stopPropagation()
    actions.move(event.pointerId, event.clientX, event.clientY)
  }
  function drop(event: PointerEvent<HTMLElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    actions.drop(event.pointerId, event.clientX, event.clientY)
    event.currentTarget.releasePointerCapture(event.pointerId)
  }
  function cancel(event: PointerEvent<HTMLElement>) {
    actions.cancel(event.pointerId)
  }
  const held = role === 'source' || role === 'blocked'
  return (
    <span
      aria-hidden="true"
      ref={ref}
      className="absolute inset-y-0 left-0 flex translate-x-(--bar-x) items-center"
    >
      <BaseButton
        type="button"
        tabIndex={-1}
        data-link-handle=""
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        className={cn(
          'flex size-4 items-center justify-end rounded-sm pr-0.5 select-none',
          !held && 'opacity-0 group-hover:opacity-100',
          role === 'blocked' ? 'cursor-not-allowed' : 'cursor-crosshair',
        )}
      >
        <span className="pointer-events-none size-2 rounded-full border-2 border-primary bg-card ring-1 ring-card" />
      </BaseButton>
    </span>
  )
}
