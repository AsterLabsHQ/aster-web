import { Popover as BasePopover } from '@base-ui/react/popover'
import { cva } from 'class-variance-authority'
import type { ReactNode, RefObject } from 'react'
import type { OverlayAlign, OverlaySide, OverlayTrigger } from './overlay-types'
import { ActionTrigger } from './controls'
import { useScope } from './scope'
import { popupSurface } from './popup-surface'

export type PopoverProps = {
  size?: 'popover' | 'panel' | 'order'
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
  size = 'popover',
  title,
  titleHidden = false,
  side = 'bottom',
  align = 'start',
  open,
  defaultOpen,
  onOpenChange,
  children,
}: PopoverProps) {
  return (
    <BasePopover.Root
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={wrapOpenChange(onOpenChange)}
    >
      <ActionTrigger Trigger={BasePopover.Trigger} trigger={trigger} />
      <PopoverContent
        size={size}
        side={side}
        align={align}
        title={title}
        titleHidden={titleHidden}
      >
        {children}
      </PopoverContent>
    </BasePopover.Root>
  )
}

export function PopoverContent({
  size: kind = 'search',
  anchor,
  finalFocus,
  initialFocus,
  side = 'bottom',
  align = 'start',
  titleHidden,
  title,
  children,
}: Required<Pick<PopoverProps, 'titleHidden' | 'title' | 'children'>> &
  Pick<PopoverProps, 'side' | 'align'> & {
    size?: PopoverProps['size'] | 'search' | 'bar'
    anchor?: RefObject<HTMLButtonElement | null> | undefined
    finalFocus?: RefObject<HTMLButtonElement | null> | undefined
    // The content takes the focus itself.
    initialFocus?: false | undefined
  }) {
  const { host } = useScope()
  return (
    <BasePopover.Portal container={host}>
      <BasePopover.Positioner
        anchor={anchor}
        side={side}
        align={align}
        sideOffset={6}
        className="z-popover"
      >
        <BasePopover.Popup
          finalFocus={finalFocus}
          initialFocus={initialFocus}
          className={popupSurface({ kind })}
        >
          <BasePopover.Title className={popoverTitle({ titleHidden })}>
            {title}
          </BasePopover.Title>
          {children}
        </BasePopover.Popup>
      </BasePopover.Positioner>
    </BasePopover.Portal>
  )
}
