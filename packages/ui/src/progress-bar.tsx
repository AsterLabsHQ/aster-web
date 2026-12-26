import { cva } from 'class-variance-authority'

const bar = cva('block w-full min-w-0', {
  variants: { size: { xs: 'h-0.5', sm: 'h-1.5' } },
})

// How much of something is done. It is only for the eye: the text beside it says the same.
export function ProgressBar({
  value,
  max,
  size = 'sm',
}: {
  readonly value: number
  readonly max: number
  readonly size?: 'xs' | 'sm'
}) {
  return (
    <progress
      aria-hidden="true"
      data-progress-bar=""
      value={max > 0 ? value : 0}
      max={max > 0 ? max : 1}
      className={bar({ size })}
    />
  )
}
