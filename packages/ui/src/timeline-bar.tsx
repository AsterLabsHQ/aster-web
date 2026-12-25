import type { OptionHue, WorkItemType } from '@aster/tokens'
import { Button as BaseButton } from '@base-ui/react/button'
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
import { CountBadge, StatusDot } from './badge'
import { cn } from './cn'
import { Tag } from './tag'
import {
  cardContext,
  iconSmSize,
  type TimelineCardPayload,
  type TimelineClusterCardPayload,
} from './timeline-card'
import { DraftDates, type BarSchedule } from './timeline-empty'
import { hoverBarContext } from './timeline-pane'
import { TypeIcon } from './type-icon'

export type TimelineBarTier =
  | 'full'
  | 'no-count'
  | 'tag-title'
  | 'icon-title'
  | 'title-only'
  | 'empty-bar'
  | 'mark-only'

function resolveBarHue(dimmed: boolean, hue: OptionHue): OptionHue {
  return dimmed ? 'gray' : hue
}

const barEdge = cva('shrink-0 self-stretch border-l-3', {
  variants: {
    type: {
      home: 'border-type-home',
      requirement: 'border-type-requirement',
      defect: 'border-type-defect',
      task: 'border-type-task',
      iteration: 'border-type-iteration',
      version: 'border-type-version',
      topic: 'border-type-topic',
      chart: 'border-type-chart',
    },
  },
})

const edgeHue = cva('shrink-0 self-stretch border-l-3', {
  variants: {
    typeHue: {
      gray: 'border-option-gray',
      blue: 'border-option-blue',
      green: 'border-option-green',
      orange: 'border-option-orange',
      purple: 'border-option-purple',
      teal: 'border-option-teal',
      red: 'border-option-red',
      yellow: 'border-option-yellow',
    },
  },
})

const markFill = cva('', {
  variants: {
    type: {
      home: 'bg-type-home',
      requirement: 'bg-type-requirement',
      defect: 'bg-type-defect',
      task: 'bg-type-task',
      iteration: 'bg-type-iteration',
      version: 'bg-type-version',
      topic: 'bg-type-topic',
      chart: 'bg-type-chart',
    },
  },
})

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
      },
    },
  },
)

const markHue = cva('', {
  variants: {
    markColor: {
      gray: 'bg-option-gray',
      blue: 'bg-option-blue',
      green: 'bg-option-green',
      orange: 'bg-option-orange',
      purple: 'bg-option-purple',
      teal: 'bg-option-teal',
      red: 'bg-option-red',
      yellow: 'bg-option-yellow',
    },
  },
})

const barTitle = cva('min-w-12 grow truncate text-caption', {
  variants: {
    dimmed: {
      true: 'font-normal text-muted-foreground',
      false: 'font-medium text-foreground',
    },
  },
})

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

type HandleActions = {
  move: (id: number, x: number, y: number) => void
  drop: (id: number, x: number, y: number) => void
  cancel: (id: number) => void
}

type LinkRole = 'source' | 'target' | 'blocked'

type StartLink = (id: number, x: number, y: number) => void

function LinkHandle({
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
  const markColor = fill ?? typeHue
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
        {milestone ? (
          <span
            ref={paintRef}
            aria-hidden="true"
            data-timeline-diamond=""
            className="pointer-events-none absolute inset-y-0 left-0 flex w-(--bar-width) translate-x-(--bar-x) items-center justify-center"
          >
            <span className="inline-flex shrink-0 rotate-45">
              {proposed ? (
                <span
                  className={cn(
                    'block size-3 shrink-0 border border-primary bg-selected',
                    outline,
                  )}
                />
              ) : dimmed ? (
                <span
                  className={cn(
                    'block size-3 shrink-0 border border-border-strong bg-sunken group-hover:border-foreground',
                    outline,
                  )}
                />
              ) : (
                <span
                  className={cn(
                    'block size-3 shrink-0 border border-border-strong group-hover:border-foreground',
                    type && !fill ? markFill({ type }) : markHue({ markColor }),
                    outline,
                  )}
                />
              )}
            </span>
          </span>
        ) : tier === 'mark-only' ? (
          proposed ? (
            <span
              ref={paintRef}
              aria-hidden="true"
              data-timeline-mark=""
              className={cn(
                'pointer-events-none absolute inset-y-1 left-0 block w-(--bar-width) translate-x-(--bar-x) rounded-xs bg-selected ring ring-primary',
                outline,
              )}
            />
          ) : dimmed ? (
            <span
              ref={paintRef}
              aria-hidden="true"
              data-timeline-mark=""
              className={cn(
                'pointer-events-none absolute inset-y-1 left-0 block w-(--bar-width) translate-x-(--bar-x) rounded-xs bg-sunken ring ring-border-strong group-hover:ring-foreground',
                outline,
              )}
            />
          ) : (
            <span
              ref={paintRef}
              aria-hidden="true"
              data-timeline-mark=""
              className={cn(
                'pointer-events-none absolute inset-y-1 left-0 block w-(--bar-width) translate-x-(--bar-x) rounded-xs ring ring-border-strong group-hover:ring-foreground',
                type && !fill ? markFill({ type }) : markHue({ markColor }),
                outline,
              )}
            />
          )
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'flex h-full min-w-0 grow items-center',
              schedule && 'overflow-hidden rounded-xs',
            )}
          >
            {proposed ? (
              <span className="shrink-0 self-stretch border-l-3 border-primary" />
            ) : dimmed ? (
              <span className="shrink-0 self-stretch border-l-3 border-border-strong" />
            ) : (
              <span
                className={type ? barEdge({ type }) : edgeHue({ typeHue })}
              />
            )}
            {tier !== 'empty-bar' && (
              <span className="flex min-w-0 grow items-center gap-1.5 px-1.5">
                {(tier === 'full' ||
                  tier === 'no-count' ||
                  tier === 'tag-title') && (
                  <span className="inline-flex max-w-24 shrink-0 overflow-hidden">
                    <Tag hue={resolveBarHue(dimmed, typeHue)}>{typeLabel}</Tag>
                  </span>
                )}
                {tier === 'icon-title' && type && (
                  <span className="inline-flex shrink-0">
                    <TypeIcon type={type} size={iconSmSize()} />
                  </span>
                )}
                <span className={barTitle({ dimmed })}>{title}</span>
                {(tier === 'full' || tier === 'no-count') &&
                  nodeLabel !== undefined &&
                  nodeHue !== undefined && (
                    <span
                      className={cn(
                        'inline-flex max-w-24 min-w-0 shrink-0 items-center gap-1 overflow-hidden text-caption',
                        (dimmed || !fill) && 'text-muted-foreground',
                      )}
                    >
                      <StatusDot hue={resolveBarHue(dimmed, nodeHue)} />
                      <span className="min-w-0 truncate">{nodeLabel}</span>
                    </span>
                  )}
                {tier === 'full' && trailingCount !== undefined && (
                  <CountBadge count={trailingCount} format={formatCount} />
                )}
              </span>
            )}
          </span>
        )}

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
