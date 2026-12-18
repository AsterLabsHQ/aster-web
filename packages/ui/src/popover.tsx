import { Popover as BasePopover } from '@base-ui/react/popover'
import { cva } from 'class-variance-authority'
import type { ReactNode } from 'react'
import type { OverlayAlign, OverlaySide, OverlayTrigger } from './overlay-types'
import { ActionTrigger } from './controls'
import { useScope } from './scope'

export type PopoverProps = {
  trigger: OverlayTrigger
  title: string
  titleHidden?: boolean
  side?: OverlaySide
  align?: OverlayAlign
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  children: ReactNode
}

const popoverTitle = cva('', {
  variants: {
    titleHidden: {
      true: 'sr-only',
      false: 'mb-2 text-title-sm text-popover-foreground',
    },
  },
})

function wrapOpenChange(onOpenChange: PopoverProps['onOpenChange']) {
  if (onOpenChange === undefined) return undefined
  return (next: boolean) => {
    onOpenChange(next)
  }
}

export function Popover({
  trigger,
  title,
  titleHidden = false,
  side = 'bottom',
  align = 'start',
  open,
  defaultOpen,
  onOpenChange,
  children,
}: PopoverProps) {
  const { host } = useScope()
  return (
    <BasePopover.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={wrapOpenChange(onOpenChange)}
    >
      <ActionTrigger Trigger={BasePopover.Trigger} trigger={trigger} />
      <BasePopover.Portal container={host}>
        <BasePopover.Positioner
          side={side}
          align={align}
          sideOffset={6}
          className="z-popover"
        >
          <BasePopover.Popup className="max-h-(--available-height) w-70 max-w-(--available-width) origin-(--transform-origin) overflow-auto rounded-md bg-popover p-3 wrap-anywhere text-popover-foreground shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100">
            <BasePopover.Title className={popoverTitle({ titleHidden })}>
              {title}
            </BasePopover.Title>
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  )
}
