import { Button as BaseButton } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'

export type MetricCardProps = {
  label: string
  value: number
  format: (value: number) => string
  // More about the value, such as the same in another unit.
  detail?: string | undefined
  tone?: 'default' | 'risk' | undefined
  onSelect?: (() => void) | undefined
}

const card = cva(
  'flex w-full flex-col items-start gap-1 rounded-md border border-border bg-card px-4 py-3 text-left',
  {
    variants: {
      interactive: {
        true: 'cursor-pointer hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast',
        false: '',
      },
    },
  },
)

const metricValue = cva('text-display tabular-nums', {
  variants: {
    tone: {
      default: 'text-foreground',
      risk: 'text-destructive-text',
    },
  },
})

export function MetricCard({
  label,
  value,
  format,
  detail,
  tone = 'default',
  onSelect,
}: MetricCardProps) {
  const content = (
    <>
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className={metricValue({ tone })}>{format(value)}</span>
      {detail !== undefined && (
        <span className="text-caption text-muted-foreground tabular-nums">
          {detail}
        </span>
      )}
    </>
  )
  if (onSelect !== undefined) {
    return (
      <BaseButton
        type="button"
        onClick={onSelect}
        className={card({ interactive: true })}
      >
        {content}
      </BaseButton>
    )
  }
  return <div className={card({ interactive: false })}>{content}</div>
}

// Numbers that belong together. They take as many lines as the place needs.
export function MetricCards({
  label,
  cards,
}: {
  readonly label: string
  readonly cards: readonly (Omit<MetricCardProps, 'onSelect'> & {
    readonly id: string
  })[]
}) {
  return (
    <section aria-label={label} data-metric-cards="" className="min-w-0">
      <div className="grid grid-cols-2 gap-3">
        {cards.map(({ id, label: name, value, format, detail, tone }) => (
          <MetricCard
            key={id}
            label={name}
            value={value}
            format={format}
            detail={detail}
            tone={tone}
          />
        ))}
      </div>
    </section>
  )
}
