import type { IconName } from '@aster/ui/icons'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import { useId, type RefObject } from 'react'
import { Glyph } from './glyph'
import type { OverlaySide } from './overlay-types'
import { useScope } from './scope'

export type TooltipSide = OverlaySide

export type TooltipProps = {
  content: string
  side?: TooltipSide
  delay?: number | undefined
} & (
  | { children: string; icon?: never; label?: never }
  | { icon: IconName; label: string; children?: never }
)

const tooltipPopup = cva(
  'max-h-(--available-height) max-w-(--available-width) origin-(--transform-origin) overflow-auto rounded-xs bg-tooltip px-2 py-1 text-caption wrap-anywhere text-tooltip-foreground transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-instant:transition-none data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
  {
    variants: {
      theme: {
        light: '',
        dark: 'ring ring-border',
      },
    },
  },
)

export function TooltipPortal({
  anchor,
  content,
  side = 'top',
}: {
  anchor?: RefObject<HTMLElement | null>
  content: string
  side?: TooltipSide
}) {
  const { host, theme } = useScope()
  return (
    <BaseTooltip.Portal container={host}>
      <BaseTooltip.Positioner
        anchor={anchor}
        side={side}
        sideOffset={6}
        className="z-popover"
      >
        <BaseTooltip.Popup role="tooltip" className={tooltipPopup({ theme })}>
          {content}
        </BaseTooltip.Popup>
      </BaseTooltip.Positioner>
    </BaseTooltip.Portal>
  )
}

export function Tooltip({
  content,
  side = 'top',
  delay,
  icon,
  label,
  children,
}: TooltipProps) {
  const id = useId()
  const describe = (label ?? children) !== content
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger
        type="button"
        aria-label={label}
        aria-describedby={describe ? id : undefined}
        delay={delay}
        className="inline-flex min-h-6 max-w-full min-w-6 cursor-default items-center rounded-xs bg-transparent text-left"
      >
        {icon === undefined ? children : <Glyph name={icon} />}
      </BaseTooltip.Trigger>
      {describe && (
        <span id={id} className="hidden">
          {content}
        </span>
      )}
      <TooltipPortal content={content} side={side} />
    </BaseTooltip.Root>
  )
}
