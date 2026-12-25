import { Calendar, ChevronDown, CircleAlert, Pencil } from '@aster/ui/icons'
import { cn } from './cn'
import { useState, type PointerEvent } from 'react'

export function GridPendingMarker({ label }: { label: string }) {
  return (
    <>
      <span
        aria-hidden="true"
        data-grid-pending=""
        className="size-1.5 shrink-0 rounded-full bg-info-text"
      />
      <span className="sr-only">{label}</span>
    </>
  )
}

export function GridErrorMarker() {
  return (
    <span
      aria-hidden="true"
      data-grid-error=""
      className="inline-flex shrink-0 items-center text-destructive-text"
    >
      <CircleAlert size="xs" />
    </span>
  )
}

export function GridEditAffordance({
  date,
  picker,
  active,
  onEdit,
}: {
  active: boolean
  date: boolean
  picker: boolean
  onEdit: () => void
}) {
  const [pressed, setPressed] = useState(false)
  function handleDown(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0) return
    setPressed(true)
    event.preventDefault()
    event.stopPropagation()
  }
  function handleUp(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0) return
    event.stopPropagation()
    if (!pressed) return
    setPressed(false)
    onEdit()
  }
  function handleCancel() {
    setPressed(false)
  }
  return (
    <span
      aria-hidden="true"
      data-grid-edit-affordance=""
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleCancel}
      className={cn(
        'inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-faint-foreground hover:bg-accent',
        active ? 'opacity-100' : 'group-hover:opacity-100 can-hover:opacity-0',
      )}
    >
      {date ? (
        <Calendar size="xs" />
      ) : picker ? (
        <ChevronDown size="xs" />
      ) : (
        <Pencil size="xs" />
      )}
    </span>
  )
}
