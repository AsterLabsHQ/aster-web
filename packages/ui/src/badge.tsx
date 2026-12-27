import type { OptionHue } from '@aster/tokens'
import { cva } from 'class-variance-authority'

export type CountBadgeProps = {
  count: number
  format: (count: number, capped: boolean) => string
  max?: number
  tone?: 'destructive' | 'neutral'
}

export type StatusDotProps = {
  hue: OptionHue
}

export function formatCount(
  count: number,
  format: CountBadgeProps['format'],
  max = 99,
): string {
  if (!Number.isInteger(max) || max <= 0) throw new RangeError('BADGE_MAX')
  const whole = Math.floor(count)
  if (!Number.isFinite(whole) || whole <= 0) return ''
  return format(Math.min(whole, max), whole > max)
}

const countBadge = cva(
  'inline-flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-micro tabular-nums',
  {
    variants: {
      tone: {
        destructive: 'bg-destructive text-destructive-foreground',
        neutral: 'bg-muted text-muted-foreground',
      },
    },
  },
)

const statusDot = cva('inline-block size-1.5 shrink-0 rounded-full', {
  variants: {
    hue: {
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

export function CountBadge({
  count,
  format,
  max = 99,
  tone = 'neutral',
}: CountBadgeProps) {
  const text = formatCount(count, format, max)
  if (text.length === 0) return null
  return (
    <span aria-hidden="true" className={countBadge({ tone })}>
      {text}
    </span>
  )
}

export function StatusDot({ hue }: StatusDotProps) {
  return <span aria-hidden="true" className={statusDot({ hue })} />
}
