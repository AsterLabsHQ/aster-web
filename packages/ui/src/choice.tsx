import { cva } from 'class-variance-authority'
import type { ReactNode } from 'react'

const choiceBox = cva(
  'inline-flex size-4 items-center justify-center border border-input bg-card text-primary-foreground group-data-checked:bg-primary',
  {
    variants: {
      kind: {
        grid: 'rounded-xs group-data-indeterminate:bg-primary',
        checkbox:
          'rounded-xs group-data-indeterminate:bg-primary motion-safe:transition-colors motion-safe:duration-fast',
        radio: 'mt-0.5 shrink-0 rounded-full',
        card: 'mt-0.5 shrink-0 rounded-full group-data-checked:border-selected-foreground',
      },
    },
  },
)

type BoxProps = { children: ReactNode } & (
  | { inGrid: boolean; layout?: never }
  | { layout: 'list' | 'cards'; inGrid?: never }
)
export function ChoiceBox({ children, layout, inGrid }: BoxProps) {
  const kind =
    layout === undefined
      ? inGrid
        ? 'grid'
        : 'checkbox'
      : layout === 'cards'
        ? 'card'
        : 'radio'
  return <span className={choiceBox({ kind })}>{children}</span>
}

export function ChoiceText({
  label,
  labelId,
  description,
  descriptionId,
}: {
  label: string
  labelId: string
  description: string | undefined
  descriptionId: string
}) {
  return (
    <span className="min-w-0 flex-1 wrap-anywhere">
      <span id={labelId}>{label}</span>
      {description !== undefined && (
        <span
          id={descriptionId}
          className="block text-caption text-muted-foreground"
        >
          {description}
        </span>
      )}
    </span>
  )
}
