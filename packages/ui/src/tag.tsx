import type { OptionHue } from '@aster/tokens'
import { Bot, X } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { TooltipPortal } from './tooltip'

const tag = cva(
  'my-px inline-flex h-control-xs max-w-full items-center gap-1 rounded-xs px-1.5 text-caption',
  {
    variants: {
      variant: { subtle: '', solid: 'text-option-foreground' },
      hue: {
        gray: '',
        blue: '',
        green: '',
        orange: '',
        purple: '',
        teal: '',
        red: '',
        yellow: '',
        pink: '',
        brown: '',
      },
    },
    compoundVariants: [
      {
        variant: 'subtle',
        hue: 'gray',
        class: 'bg-option-gray-subtle text-option-gray-text',
      },
      {
        variant: 'subtle',
        hue: 'blue',
        class: 'bg-option-blue-subtle text-option-blue-text',
      },
      {
        variant: 'subtle',
        hue: 'green',
        class: 'bg-option-green-subtle text-option-green-text',
      },
      {
        variant: 'subtle',
        hue: 'orange',
        class: 'bg-option-orange-subtle text-option-orange-text',
      },
      {
        variant: 'subtle',
        hue: 'purple',
        class: 'bg-option-purple-subtle text-option-purple-text',
      },
      {
        variant: 'subtle',
        hue: 'teal',
        class: 'bg-option-teal-subtle text-option-teal-text',
      },
      {
        variant: 'subtle',
        hue: 'red',
        class: 'bg-option-red-subtle text-option-red-text',
      },
      {
        variant: 'subtle',
        hue: 'yellow',
        class: 'bg-option-yellow-subtle text-option-yellow-text',
      },
      {
        variant: 'subtle',
        hue: 'pink',
        class: 'bg-option-pink-subtle text-option-pink-text',
      },
      {
        variant: 'subtle',
        hue: 'brown',
        class: 'bg-option-brown-subtle text-option-brown-text',
      },
      { variant: 'solid', hue: 'gray', class: 'bg-option-gray' },
      { variant: 'solid', hue: 'blue', class: 'bg-option-blue' },
      { variant: 'solid', hue: 'green', class: 'bg-option-green' },
      { variant: 'solid', hue: 'orange', class: 'bg-option-orange' },
      { variant: 'solid', hue: 'purple', class: 'bg-option-purple' },
      { variant: 'solid', hue: 'teal', class: 'bg-option-teal' },
      { variant: 'solid', hue: 'red', class: 'bg-option-red' },
      { variant: 'solid', hue: 'yellow', class: 'bg-option-yellow' },
      { variant: 'solid', hue: 'pink', class: 'bg-option-pink' },
      { variant: 'solid', hue: 'brown', class: 'bg-option-brown' },
    ],
  },
)

export type TagProps = {
  hue: OptionHue
  variant?: 'subtle' | 'solid' | undefined
  children: string
  agent?: boolean
  truncated?: boolean
  remove?: { label: string; onRemove: () => void }
}

export function Tag({
  hue,
  variant = 'subtle',
  children,
  agent = false,
  truncated = false,
  remove,
}: TagProps) {
  return (
    <span
      data-subtle-tag={variant === 'subtle' ? hue : undefined}
      className={tag({ variant, hue })}
    >
      {agent && <Bot size="xs" />}
      {truncated ? (
        <BaseTooltip.Root>
          <BaseTooltip.Trigger
            type="button"
            className="inline-flex h-6 min-w-6 cursor-default items-center rounded-xs text-left focus-visible:-outline-offset-3 focus-visible:outline-current"
          >
            <span className="min-w-0 truncate">{children}</span>
          </BaseTooltip.Trigger>
          <TooltipPortal content={children} />
        </BaseTooltip.Root>
      ) : (
        <span className="min-w-0 truncate">{children}</span>
      )}
      {remove !== undefined && (
        <BaseButton
          type="button"
          onClick={remove.onRemove}
          aria-label={remove.label}
          className="group inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-xs focus-visible:-outline-offset-3 focus-visible:outline-current"
        >
          <span className="inline-flex size-4 items-center justify-center rounded-xs group-hover:bg-current/10 motion-safe:transition-colors motion-safe:duration-fast">
            <X size="xs" />
          </span>
        </BaseButton>
      )}
    </span>
  )
}
