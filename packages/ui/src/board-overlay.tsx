import { cva } from 'class-variance-authority'
import type { Ref } from 'react'
import type { BoardCardData } from './board-data'
import { Card } from './board-card'

const overlay = cva(
  'pointer-events-none fixed top-0 left-0 w-(--spacer-width) translate-x-(--board-x) translate-y-(--board-y)',
  {
    variants: {
      kind: {
        picture: 'z-popover rounded-md shadow-overlay',
        line: 'z-popover h-0.5 rounded-xs bg-ring',
      },
    },
  },
)

export function BoardIndicator({
  ref,
  sorted,
}: {
  ref: Ref<HTMLDivElement>
  sorted: boolean
}) {
  if (sorted)
    return (
      <div
        ref={ref}
        aria-hidden="true"
        data-board-drop="sorted"
        className="pointer-events-none fixed z-sticky rounded-lg border-2 border-ring"
      />
    )
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-board-drop="line"
      className={overlay({ kind: 'line' })}
    />
  )
}

export function BoardPicture({
  ref,
  card,
  count,
  selected,
  unassignedLabel,
  hint,
}: {
  ref: Ref<HTMLDivElement>
  card: BoardCardData
  count: number
  selected: boolean
  unassignedLabel: string
  hint: string | undefined
}) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-board-picture=""
      className={overlay({ kind: 'picture' })}
    >
      <Card
        card={card}
        selected={selected}
        showCheckbox={selected}
        pending={false}
        unassignedLabel={unassignedLabel}
      />
      {count > 1 && (
        <span className="absolute -top-2 -right-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 text-caption font-medium text-primary-foreground tabular-nums">
          {count}
        </span>
      )}
      {hint !== undefined && (
        <span
          data-board-hint=""
          className="absolute top-full left-0 mt-2 rounded-sm bg-tooltip px-2 py-1 text-caption wrap-anywhere text-tooltip-foreground shadow-raised"
        >
          {hint}
        </span>
      )}
    </div>
  )
}
