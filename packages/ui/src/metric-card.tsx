import { Button as BaseButton } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'

export type MetricCardProps = {
  label: string
  value: number
  format: (value: number) => string
  tone?: 'default' | 'risk'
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
  tone = 'default',
  onSelect,
}: MetricCardProps) {
  const content = (
    <>
      <span className="text-caption text-muted-foreground">{label}</span>
      <span className={metricValue({ tone })}>{format(value)}</span>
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
