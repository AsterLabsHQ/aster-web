import { Plus } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import { useState, type MouseEvent, type PointerEvent, type Ref } from 'react'
import { cn } from './cn'
import { position } from './edge-scroll'

export type BarSchedule = {
  start: boolean
  end: boolean
  press: (
    part: 'start' | 'end' | 'bar',
    id: number,
    x: number,
    y: number,
  ) => void
  movePointer: (
    type: 'move' | 'drop',
    id: number,
    x: number,
    y: number,
  ) => boolean | undefined
  cancel: (id: number) => void
}

const draftText = cva(
  'pointer-events-none absolute translate-x-(--label-x) rounded-xs bg-tooltip px-2 py-1 text-caption whitespace-nowrap text-tooltip-foreground',
  {
    variants: {
      above: { true: 'bottom-full mb-1', false: 'top-full mt-1' },
      right: { true: 'right-0', false: 'left-0' },
    },
  },
)

// The dates beside a bar that a person moves or draws.
export function DraftDates({
  ref,
  above,
  right,
  children,
}: {
  readonly ref: Ref<HTMLSpanElement> | undefined
  readonly above: boolean
  readonly right: boolean
  readonly children: string
}) {
  return (
    <span ref={ref} className={draftText({ above, right })}>
      {children}
    </span>
  )
}

function placeOf(event: MouseEvent<HTMLElement>) {
  return position(event.currentTarget, event.clientX, event.clientY).x
}

type EmptyGhost = {
  readonly ref: Ref<HTMLSpanElement>
  // The picker of the dates stands at it.
  readonly anchorRef: Ref<HTMLSpanElement> | undefined
  readonly draft:
    | {
        readonly label: string
        readonly above: boolean
        readonly right: boolean
        readonly ref: Ref<HTMLSpanElement>
      }
    | undefined
}

// The row of an item without dates. The place of a first bar follows the pointer. A drag
// draws the bar, and a press asks for its dates.
export function TimelineEmptyPart({
  id,
  accessibleName,
  active,
  enabled,
  ghost,
  onPoint,
  onPress,
  onOpen,
  movePointer,
  onCancel,
}: {
  readonly id: string
  readonly accessibleName: string
  readonly active: boolean
  readonly enabled: boolean
  readonly ghost: EmptyGhost | undefined
  // From the start of the row. Without a place the pointer has left.
  readonly onPoint: (at: number | undefined) => void
  readonly onPress: (at: number, id: number, x: number, y: number) => void
  // Without a place for a click that no pointer made.
  readonly onOpen: (at: number | undefined) => void
  readonly movePointer: BarSchedule['movePointer']
  readonly onCancel: (id: number) => void
}) {
  const [drawn, setDrawn] = useState(false)
  function press(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    // This press ends what is open. Its click must not start something new, and the
    // chart takes the focus as from any other place.
    setDrawn(!enabled)
    if (!enabled) return
    event.stopPropagation()
    // A finger scrolls. Its tap still opens the picker.
    if (!event.isPrimary || event.pointerType === 'touch') return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true, focusVisible: false })
    event.currentTarget.setPointerCapture(event.pointerId)
    onPress(placeOf(event), event.pointerId, event.clientX, event.clientY)
  }
  function move(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'touch') return
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      onPoint(placeOf(event))
      return
    }
    const { pointerId, clientX, clientY } = event
    if (movePointer('move', pointerId, clientX, clientY) === true)
      setDrawn(true)
  }
  function drop(event: PointerEvent<HTMLElement>) {
    const { pointerId, clientX, clientY } = event
    if (!event.currentTarget.hasPointerCapture(pointerId)) return
    if (movePointer('drop', pointerId, clientX, clientY) === true)
      setDrawn(true)
    event.currentTarget.releasePointerCapture(pointerId)
  }
  function leave() {
    onPoint(undefined)
  }
  function cancel(event: PointerEvent<HTMLElement>) {
    onCancel(event.pointerId)
  }
  function click(event: MouseEvent<HTMLElement>) {
    if (!enabled) return
    if (event.detail === 0) onOpen(undefined)
    else if (!drawn) onOpen(placeOf(event))
  }
  const ghostRef = ghost?.ref
  const ghostAnchorRef = ghost?.anchorRef
  const draft = ghost?.draft
  const draftRef = draft?.ref
  const draftAbove = draft?.above === true
  const draftRight = draft?.right === true
  const draftLabel = draft?.label
  return (
    <td
      id={id}
      aria-colindex={1}
      data-active={active ? '' : undefined}
      data-timeline-empty=""
      className="absolute inset-0"
    >
      <BaseButton
        type="button"
        tabIndex={-1}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerLeave={leave}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onClick={click}
        className={cn(
          'absolute inset-0 select-none',
          enabled && 'cursor-crosshair',
        )}
      >
        <span className="sr-only">{accessibleName}</span>
      </BaseButton>
      {ghost && (
        <span
          ref={ghostRef}
          aria-hidden="true"
          data-timeline-ghost=""
          data-schedule-draft={draft ? '' : undefined}
          className="pointer-events-none absolute top-0 left-0 block w-(--bar-width) translate-x-(--bar-x) translate-y-(--lane-y)"
        >
          <span
            ref={ghostAnchorRef}
            data-timeline-ghost-face=""
            className={cn(
              'flex items-center justify-center rounded-xs border border-primary bg-selected text-primary',
              !draft && 'border-dashed',
            )}
          >
            {!draft && <Plus size="sm" />}
          </span>
          {draftLabel !== undefined && (
            <DraftDates ref={draftRef} above={draftAbove} right={draftRight}>
              {draftLabel}
            </DraftDates>
          )}
        </span>
      )}
    </td>
  )
}
