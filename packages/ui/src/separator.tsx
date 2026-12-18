import { Separator as BaseSeparator } from '@base-ui/react/separator'
import { cva } from 'class-variance-authority'

export type SeparatorOrientation = 'horizontal' | 'vertical'

export type SeparatorProps = {
  orientation?: SeparatorOrientation
  label?: string | undefined
}

const separator = cva('shrink-0 bg-border', {
  variants: {
    orientation: {
      horizontal: 'h-px w-full',
      vertical: 'w-px self-stretch',
    },
  },
})

export function Separator({
  orientation = 'horizontal',
  label,
}: SeparatorProps) {
  const semantic = label !== undefined && label.trim().length > 0
  if (semantic) {
    return (
      <BaseSeparator
        orientation={orientation}
        aria-label={label}
        className={separator({ orientation })}
      />
    )
  }
  return (
    <BaseSeparator
      orientation={orientation}
      aria-hidden="true"
      className={separator({ orientation })}
    />
  )
}
