import { cva } from 'class-variance-authority'
import type { Ref } from 'react'

const upperTick = cva(
  'absolute top-0 left-0 flex h-full w-(--bar-width) translate-x-(--bar-x) items-center overflow-hidden font-medium text-foreground',
  {
    variants: {
      divider: {
        true: 'border-r border-border-subtle',
        false: '',
      },
    },
  },
)

export function TimelineUpperTick({
  ref,
  label,
  divider = true,
}: {
  ref?: Ref<HTMLDivElement>
  label: string
  divider?: boolean
}) {
  return (
    <div ref={ref} className={upperTick({ divider })}>
      <span className="min-w-0 truncate px-2 tabular-nums">{label}</span>
    </div>
  )
}

const lowerTick = cva(
  'absolute top-0 left-0 flex h-full w-(--bar-width) translate-x-(--bar-x) items-center justify-center overflow-hidden text-center',
  {
    variants: {
      today: {
        true: 'bg-selected font-medium text-selected-foreground',
        false: 'text-muted-foreground',
      },
      nonWorking: {
        true: '',
        false: '',
      },
      divider: {
        true: 'border-r border-border-subtle',
        false: '',
      },
    },
    compoundVariants: [
      {
        today: false,
        nonWorking: true,
        className: 'bg-timeline-nonworking',
      },
    ],
  },
)

export function TimelineLowerTick({
  ref,
  label,
  today,
  nonWorking,
  divider = true,
}: {
  ref?: Ref<HTMLDivElement>
  label: string
  today: boolean
  nonWorking: boolean
  divider?: boolean
}) {
  return (
    <div
      ref={ref}
      data-today={today ? '' : undefined}
      data-nonworking={nonWorking ? '' : undefined}
      className={lowerTick({ today, nonWorking, divider })}
    >
      <span className="min-w-0 truncate px-1 tabular-nums">{label}</span>
    </div>
  )
}

export function TimelineNonWorkingColumn({
  ref,
}: {
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div
      ref={ref}
      data-nonworking-column=""
      className="absolute inset-y-0 left-0 w-(--bar-width) translate-x-(--bar-x) bg-timeline-nonworking"
    />
  )
}

export function TimelineGridColumn({ ref }: { ref?: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      className="absolute inset-y-0 left-0 w-(--bar-width) translate-x-(--bar-x) border-r border-border-subtle"
    />
  )
}
