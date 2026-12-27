import type { OptionHue, WorkItemType } from '@aster/tokens'
import { cva } from 'class-variance-authority'
import type { Ref } from 'react'
import { CountBadge, StatusDot } from './badge'
import { cn } from './cn'
import { Tag } from './tag'
import { iconSmSize } from './timeline-card'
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
      pink: 'border-option-pink',
      brown: 'border-option-brown',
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
      pink: 'bg-option-pink',
      brown: 'bg-option-brown',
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

// What a bar shows: a diamond, a mark, or as much of its item as fits.
export function TimelineBarFace({
  paintRef,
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
  proposed,
  critical,
  clipped,
}: {
  paintRef?: Ref<HTMLSpanElement> | undefined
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
  proposed: boolean
  critical: boolean
  // The handles of a bar reach over its edges, so its content is cut off instead.
  clipped: boolean
}) {
  const markColor = fill ?? typeHue
  const outline = critical && 'inset-ring-2 inset-ring-timeline-critical'
  return milestone ? (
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
        clipped && 'overflow-hidden rounded-xs',
      )}
    >
      {proposed ? (
        <span className="shrink-0 self-stretch border-l-3 border-primary" />
      ) : dimmed ? (
        <span className="shrink-0 self-stretch border-l-3 border-border-strong" />
      ) : (
        <span className={type ? barEdge({ type }) : edgeHue({ typeHue })} />
      )}
      {tier !== 'empty-bar' && (
        <span className="flex min-w-0 grow items-center gap-1.5 px-1.5">
          {(tier === 'full' || tier === 'no-count' || tier === 'tag-title') && (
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
  )
}
