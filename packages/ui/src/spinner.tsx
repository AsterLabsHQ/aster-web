import { cva } from 'class-variance-authority'

export type SpinnerSize = 'sm' | 'md'

export type SpinnerProps = {
  size?: SpinnerSize
  label: string
}

const spinnerArc = cva(
  'inline-block shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current motion-reduce:animate-none',
  {
    variants: {
      size: {
        sm: 'size-3.5',
        md: 'size-4',
      },
    },
  },
)

export function SpinnerArc({ size = 'md' }: { size?: SpinnerSize }) {
  return <span aria-hidden="true" className={spinnerArc({ size })} />
}

export function Spinner({ size = 'md', label }: SpinnerProps) {
  return (
    <output aria-label={label} className="inline-flex items-center">
      <SpinnerArc size={size} />
      <span className="sr-only">{label}</span>
    </output>
  )
}
