import type { OptionHue, WorkItemType } from '@aster/tokens'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { cva } from 'class-variance-authority'
import {
  useContext,
  useRef,
  useState,
  type ComponentRef,
  type PointerEvent,
  type Ref,
} from 'react'
import { cn } from './cn'
import { TimelineBarFace, type TimelineBarTier } from './timeline-bar-face'
import {
  cardContext,
  type TimelineCardPayload,
  type TimelineClusterCardPayload,
} from './timeline-card'
import { DraftDates, type BarSchedule } from './timeline-empty'
import { hoverBarContext } from './timeline-pane'
import {
  LinkHandle,
  type HandleActions,
  type LinkRole,
  type StartLink,
} from './timeline-link-handle'

const barCell = cva(
  'absolute top-0 left-0 w-(--bar-width) translate-x-(--bar-x) translate-y-(--lane-y)',
  {
    variants: {
      old: { true: 'flex items-center justify-center', false: 'block' },
      linking: { true: 'group', false: '' },
      pointerPassthrough: {
        true: 'pointer-events-none',
        false: '',
      },
    },
    defaultVariants: { old: false },
  },
)

const barTrigger = cva('relative flex w-full items-center text-left', {
  variants: {
    surface: {
      mark: 'group rounded-sm bg-transparent',
      proposed:
        'overflow-hidden rounded-xs border border-primary bg-selected text-foreground',
      bar: 'rounded-xs border border-border bg-timeline-bar text-foreground hover:bg-accent hover:shadow-raised',
      dimmed:
        'rounded-xs border border-border-subtle bg-sunken text-muted-foreground hover:bg-accent hover:shadow-raised',
    },
    pointer: {
      cluster: 'pointer-events-none',
      normal: 'cursor-pointer',
      move: 'group cursor-grab select-none',
      drag: 'cursor-grabbing select-none',
    },
  },
  compoundVariants: [
    {
      surface: ['bar', 'dimmed'],
      pointer: ['normal', 'cluster'],
      className: 'overflow-hidden',
    },
  ],
})

// The color of the status instead of the neutral surface.
const barFill = cva(
  'relative flex w-full items-center rounded-xs border border-border text-left hover:shadow-raised',
  {
    variants: {
      pointer: {
        cluster: 'pointer-events-none overflow-hidden',
        normal: 'cursor-pointer overflow-hidden',
        move: 'group cursor-grab select-none',
        drag: 'cursor-grabbing select-none',
      },
      fill: {
        gray: 'bg-option-gray-subtle text-option-gray-text',
        blue: 'bg-option-blue-subtle text-option-blue-text',
        green: 'bg-option-green-subtle text-option-green-text',
        orange: 'bg-option-orange-subtle text-option-orange-text',
        purple: 'bg-option-purple-subtle text-option-purple-text',
        teal: 'bg-option-teal-subtle text-option-teal-text',
        red: 'bg-option-red-subtle text-option-red-text',
        yellow: 'bg-option-yellow-subtle text-option-yellow-text',
        pink: 'bg-option-pink-subtle text-option-pink-text',
        brown: 'bg-option-brown-subtle text-option-brown-text',
      },
    },
  },
)

export type TimelineClusterOverlay = {
  readonly triggerId: string
  readonly widthRef: Ref<HTMLButtonElement>
  readonly payload: TimelineClusterCardPayload
  readonly accessibleName: string
}

export function TimelineOldBar({
  ref,
  milestone,
}: {
  ref: Ref<ComponentRef<'td'>>
  milestone: boolean
}) {
  return (
    <td
      ref={ref}
      data-schedule-old=""
      aria-hidden="true"
      className={cn(
        barCell({ pointerPassthrough: true, old: true }),
        !milestone && 'rounded-xs border border-dashed border-border-strong',
      )}
    >
      {milestone && (
        <span className="block size-3 shrink-0 rotate-45 border border-dashed border-border-strong" />
      )}
    </td>
  )
}

export function TimelineBarPart({
  linkHandle,
  linkStart,
  linkRole,
  linkRef,
  anchorRef,
  schedule,
  draftLabel,
  draftAbove,
  draftRight,
  labelRef,
  motionScope,
  proposalPosition,
  ref,
  paintRef,
  id,
  triggerId,
  colIndex,
  accessibleName,
  describedById,
  title,
  type,
  typeLabel,
  typeHue,
  nodeLabel,
  nodeHue,
  fill,
  trailingCount,
  formatCount,
  tier,
  milestone,
  dimmed,
  active,
  clustered = false,
  critical = false,
  barId,
  clusterOverlay,
  detail,
  onActivate,
  onOpen,
}: {
  linkHandle?: HandleActions | undefined
  linkStart?: StartLink
  linkRole?: LinkRole | undefined
  linkRef?: Ref<HTMLSpanElement>
  anchorRef?: Ref<HTMLButtonElement> | undefined
  schedule?: BarSchedule | undefined
  draftLabel?: string | undefined
  draftAbove?: boolean
  draftRight?: boolean
  labelRef?: Ref<HTMLSpanElement> | undefined
  motionScope?: string | undefined
  proposalPosition?: string | undefined
  ref?: Ref<ComponentRef<'td'>>
  paintRef?: Ref<HTMLSpanElement> | undefined
  id: string
  triggerId: string
  colIndex: number
  accessibleName: string
  describedById?: string | undefined
  title: string
  type: WorkItemType | undefined
  typeLabel: string
  typeHue: OptionHue
  nodeLabel?: string | undefined
  nodeHue?: OptionHue | undefined
  // Fills the bar with this color.
  fill?: OptionHue | undefined
  trailingCount?: number | undefined
  formatCount: (count: number, capped: boolean) => string
  tier: TimelineBarTier
  milestone: boolean
  dimmed: boolean
  active: boolean
  critical?: boolean | undefined
  barId?: string
  clustered?: boolean
  clusterOverlay?: TimelineClusterOverlay | undefined
  detail?: TimelineCardPayload | undefined
  onActivate: () => void
  // Opens the item itself. The card then shows on hover only.
  onOpen?: (() => void) | undefined
}) {
  const card = useContext(cardContext)
  if (!card) throw Error('TIMELINE_CARD_CONTEXT')

  const highlight = useContext(hoverBarContext)

  const start = useRef<HTMLSpanElement>(null)
  const end = useRef<HTMLSpanElement>(null)
  const [blocked, setBlocked] = useState(false)
  const dragging = draftLabel !== undefined
  const proposed = proposalPosition !== undefined
  const [motion, setMotion] = useState({
    proposalPosition,
    motionScope,
    animate: false,
  })
  if (
    proposalPosition !== motion.proposalPosition ||
    motionScope !== motion.motionScope ||
    (dragging && motion.animate)
  ) {
    setMotion({
      proposalPosition,
      motionScope,
      animate:
        !dragging &&
        motionScope === motion.motionScope &&
        proposalPosition !== motion.proposalPosition,
    })
  }
  const animate = motion.animate
  function click(
    event: Parameters<NonNullable<BasePopover.Trigger.Props['onClick']>>[0],
  ) {
    if (blocked || dragging) {
      event.preventBaseUIHandler()
      return
    }
    if (!onOpen) return
    event.preventBaseUIHandler()
    // Resting on the pressed bar must not lay the card over the opened item.
    card?.setPressed(event.currentTarget)
    onOpen()
  }
  function move(event: PointerEvent<HTMLElement>) {
    if (!blocked && !dragging && event.buttons === 0) {
      const target = event.currentTarget
      card?.setPressed((pressed) => (pressed === target ? undefined : pressed))
    }
    if (
      event.currentTarget.hasPointerCapture(event.pointerId) &&
      schedule?.movePointer(
        'move',
        event.pointerId,
        event.clientX,
        event.clientY,
      ) === true
    )
      setBlocked(true)
  }
  function drop(event: PointerEvent<HTMLElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    if (
      schedule?.movePointer(
        'drop',
        event.pointerId,
        event.clientX,
        event.clientY,
      ) === true
    )
      setBlocked(true)
    event.currentTarget.releasePointerCapture(event.pointerId)
  }
  function cancel(event: PointerEvent<HTMLElement>) {
    schedule?.cancel(event.pointerId)
  }
  function enterBar(event: PointerEvent<HTMLElement>) {
    if (event.movementX !== 0 || event.movementY !== 0) highlight?.(barId)
  }
  function leaveBar() {
    setBlocked(false)
    highlight?.(undefined)
  }
  const outline = critical && 'inset-ring-2 inset-ring-timeline-critical'
  function activateBar(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    event.stopPropagation()
    card?.clearOverride()

    if (
      schedule &&
      event.isPrimary &&
      (event.pointerType === 'mouse' || event.pointerType === 'pen')
    ) {
      event.preventDefault()
      // Refocusing an already focused pane can keep its keyboard outline.
      event.currentTarget.focus({ preventScroll: true, focusVisible: false })
      card?.setPressed(event.currentTarget)
      const part =
        event.target === start.current
          ? 'start'
          : event.target === end.current
            ? 'end'
            : 'bar'
      event.currentTarget.setPointerCapture(event.pointerId)
      schedule.press(part, event.pointerId, event.clientX, event.clientY)
    }
    setBlocked(false)
    onActivate()
  }

  function activateCluster(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    event.stopPropagation()
    card?.clearOverride()
  }

  const surface =
    milestone || tier === 'mark-only'
      ? 'mark'
      : proposed
        ? 'proposed'
        : dimmed
          ? 'dimmed'
          : 'bar'
  const pointer = clustered
    ? 'cluster'
    : dragging
      ? 'drag'
      : schedule
        ? 'move'
        : 'normal'
  const linking = linkHandle !== undefined
  const outlined = active || linkRole === 'target'
  const pointerPassthrough = clustered && clusterOverlay === undefined
  const clusterWidthRef = clusterOverlay?.widthRef
  const clusterTriggerId = clusterOverlay?.triggerId
  const clusterPayload = clusterOverlay?.payload
  const clusterAccessibleName = clusterOverlay?.accessibleName

  return (
    <td
      ref={ref}
      id={id}
      aria-colindex={colIndex}
      aria-describedby={describedById}
      data-timeline-bar=""
      onPointerMove={enterBar}
      onPointerLeave={leaveBar}
      data-active={active ? '' : undefined}
      data-milestone={milestone ? '' : undefined}
      data-dimmed={dimmed ? '' : undefined}
      data-clustered={clustered ? '' : undefined}
      data-tier={milestone ? 'milestone' : tier}
      className={cn(
        barCell({ pointerPassthrough, linking }),
        animate &&
          'motion-safe:transition-[translate,width] motion-safe:duration-base motion-safe:ease-enter',
      )}
    >
      <BasePopover.Trigger
        handle={card.handle}
        id={triggerId}
        payload={clustered ? undefined : detail}
        ref={anchorRef}
        openOnHover={
          !clustered && !blocked && !dragging && linkRole === undefined
        }
        onClick={click}
        onPointerMove={move}
        onPointerUp={drop}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        delay={250}
        closeDelay={100}
        tabIndex={-1}
        type="button"
        aria-describedby={describedById}
        data-timeline-bar-face=""
        data-schedule-draft={dragging ? '' : undefined}
        data-proposed={proposed ? '' : undefined}
        data-critical={critical ? '' : undefined}
        data-active={outlined ? '' : undefined}
        data-link-target={linkRole === 'target' ? '' : undefined}
        onPointerDown={clustered ? undefined : activateBar}
        className={cn(
          surface === 'bar' && fill
            ? barFill({ fill, pointer })
            : barTrigger({ surface, pointer }),
          tier !== 'mark-only' && !milestone && !outlined && outline,
        )}
      >
        <span className="sr-only">{accessibleName}</span>
        {critical && outlined && !milestone && tier !== 'mark-only' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-px rounded-xs inset-ring-2 inset-ring-timeline-critical"
          />
        )}
        <TimelineBarFace
          paintRef={paintRef}
          title={title}
          type={type}
          typeLabel={typeLabel}
          typeHue={typeHue}
          nodeLabel={nodeLabel}
          nodeHue={nodeHue}
          fill={fill}
          trailingCount={trailingCount}
          formatCount={formatCount}
          tier={tier}
          milestone={milestone}
          dimmed={dimmed}
          proposed={proposed}
          critical={critical}
          clipped={schedule !== undefined}
        />

        {schedule?.start === true && (
          <span
            ref={start}
            data-schedule-part="start"
            aria-hidden="true"
            className="absolute -inset-y-px -left-px flex w-2 cursor-col-resize items-center justify-center opacity-0 group-hover:opacity-100"
          >
            <span className="pointer-events-none absolute right-px h-3 w-0.5 rounded-full bg-muted-foreground" />
          </span>
        )}
        {schedule?.end === true && (
          <span
            ref={end}
            data-schedule-part="end"
            aria-hidden="true"
            className="absolute -inset-y-px -right-px flex w-2 cursor-col-resize items-center justify-center opacity-0 group-hover:opacity-100"
          >
            <span className="pointer-events-none absolute left-px h-3 w-0.5 rounded-full bg-muted-foreground" />
          </span>
        )}
      </BasePopover.Trigger>
      {linkHandle && linkStart && linkRef && (
        <LinkHandle
          actions={linkHandle}
          start={linkStart}
          role={linkRole}
          ref={linkRef}
        />
      )}
      {draftLabel !== undefined && (
        <DraftDates
          ref={labelRef}
          above={draftAbove === true}
          right={draftRight === true}
        >
          {draftLabel}
        </DraftDates>
      )}
      {clusterOverlay !== undefined && (
        <BasePopover.Trigger
          ref={clusterWidthRef}
          handle={card.handle}
          id={clusterTriggerId}
          payload={clusterPayload}
          openOnHover
          delay={250}
          closeDelay={100}
          tabIndex={-1}
          type="button"
          data-timeline-bar-face=""
          data-timeline-cluster=""
          onPointerDown={activateCluster}
          className="absolute top-0 left-0 block w-(--bar-width) cursor-pointer rounded-sm bg-transparent"
        >
          <span className="sr-only">{clusterAccessibleName}</span>
        </BasePopover.Trigger>
      )}
    </td>
  )
}
