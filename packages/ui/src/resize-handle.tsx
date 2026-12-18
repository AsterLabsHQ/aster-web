import { Separator as BaseSeparator } from '@base-ui/react/separator'
import {
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from 'react'

type Drag = { pointer: number; x: number; width: number }

export type ResizeHandleProps = {
  ref?: Ref<HTMLDivElement>
  label: string
  width: number
  min: number
  max: number
  onPreview: (width: number | undefined) => void
  onCommit: (width: number) => void
  onExit: () => void
}

export function ResizeHandle({
  ref,
  label,
  width,
  min,
  max,
  onPreview,
  onCommit,
  onExit,
}: ResizeHandleProps) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const bound = (value: number) => Math.min(max, Math.max(min, value))

  function cancel(pointer: number) {
    if (drag?.pointer !== pointer) return
    setDrag(null)
    onPreview(undefined)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    event.stopPropagation()
    if (event.key === 'Escape' || event.key === 'Enter') {
      event.preventDefault()
      if (drag !== null) {
        cancel(drag.pointer)
        if (event.currentTarget.hasPointerCapture(drag.pointer))
          event.currentTarget.releasePointerCapture(drag.pointer)
      }
      onExit()
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    const step = event.shiftKey ? 32 : 8
    const next = bound(width + (event.key === 'ArrowRight' ? step : -step))
    if (drag === null && next !== width) onCommit(next)
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag !== null) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({ pointer: event.pointerId, x: event.clientX, width })
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (drag?.pointer === event.pointerId)
      onPreview(bound(drag.width + event.clientX - drag.x))
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (drag?.pointer !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
    const next = bound(drag.width + event.clientX - drag.x)
    setDrag(null)
    onPreview(undefined)
    if (next !== drag.width) onCommit(next)
    onExit()
  }

  function onPointerCancel(event: PointerEvent<HTMLDivElement>) {
    if (drag?.pointer !== event.pointerId) return
    cancel(event.pointerId)
    onExit()
  }

  return (
    <BaseSeparator
      ref={ref}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={width}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={-1}
      data-grid-resize=""
      data-dragging={drag !== null ? '' : undefined}
      className="absolute inset-y-0 right-0 w-2 cursor-col-resize select-none hover:bg-primary/25 focus:bg-primary/25 focus:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-dragging:bg-primary/25 data-dragging:transition-none motion-safe:transition-colors motion-safe:duration-fast motion-safe:hover:delay-intent"
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onLostPointerCapture={onPointerCancel}
    />
  )
}
