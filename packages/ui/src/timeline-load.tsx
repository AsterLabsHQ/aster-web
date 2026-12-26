import { cva } from 'class-variance-authority'
import type { ReactNode, Ref } from 'react'

const cell = cva(
  'absolute inset-y-0 left-0 flex w-(--bar-width) translate-x-(--bar-x) items-center justify-center overflow-hidden text-caption whitespace-nowrap tabular-nums',
  {
    variants: {
      over: {
        true: 'bg-destructive-subtle text-destructive-text',
        false: 'text-muted-foreground',
      },
    },
  },
)

// The hours of the days at the bottom of a lane. The header of the lane says it in words.
export function TimelineLoadStrip({
  ref,
  children,
}: {
  ref: Ref<HTMLDivElement>
  children: ReactNode
}) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="pointer-events-none absolute top-0 left-0 flex h-(--lane-height) w-full translate-y-(--lane-y) items-end"
    >
      <div
        data-timeline-load=""
        className="relative w-full border-t border-border-subtle bg-sunken"
      >
        {children}
      </div>
    </div>
  )
}

export function TimelineLoadCell({
  ref,
  over,
  children,
}: {
  ref: Ref<HTMLDivElement>
  over: boolean
  children: ReactNode
}) {
  return (
    <div ref={ref} className={cell({ over })}>
      {children}
    </div>
  )
}

// The exact days with too much work, below the sum of a longer step.
export function TimelineLoadMark({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      data-timeline-overload=""
      className="absolute bottom-0 left-0 h-0.5 w-(--bar-width) translate-x-(--bar-x) bg-destructive"
    />
  )
}
