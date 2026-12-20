import { ChevronsUpDown } from '@aster/ui/icons'
import { Menu as BaseMenu } from '@base-ui/react/menu'
import type { ReactNode } from 'react'
import { popupSurface } from './popup-surface'
import { useScope } from './scope'

export type SpaceSwitcherProps = {
  readonly label: string
  readonly current: { readonly name: string; readonly mark: ReactNode }
  readonly children: ReactNode
}

export function SpaceSwitcher({
  label,
  current,
  children,
}: SpaceSwitcherProps) {
  const { host } = useScope()
  return (
    <BaseMenu.Root>
      <BaseMenu.Trigger className="flex h-control-xl w-full cursor-pointer items-center gap-2 rounded-sm px-2 text-left font-semibold hover:bg-accent data-popup-open:bg-accent motion-safe:transition-colors motion-safe:duration-fast">
        <span className="sr-only">{label}</span>
        <span className="flex size-6 shrink-0 items-center justify-center">
          {current.mark}
        </span>
        <span className="flex-1 truncate">{current.name}</span>
        <span className="text-muted-foreground">
          <ChevronsUpDown size="sm" />
        </span>
      </BaseMenu.Trigger>
      <BaseMenu.Portal container={host}>
        <BaseMenu.Positioner
          align="start"
          sideOffset={6}
          className="z-popover w-(--anchor-width)"
        >
          <BaseMenu.Popup
            aria-label={label}
            className={popupSurface({ kind: 'select' })}
          >
            {children}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  )
}
