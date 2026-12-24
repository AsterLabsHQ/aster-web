import { Menu as BaseMenu } from '@base-ui/react/menu'
import type { ReactNode, RefObject } from 'react'
import { Avatar } from './avatar'
import { MenuParts } from './menu'

export type AccountMenuProps = {
  readonly name: string
  readonly memberId: string
  readonly triggerRef?: RefObject<HTMLButtonElement | null> | undefined
  readonly children: ReactNode
}

// The picture of the signed-in person at the end of the rail.
export function AccountMenu({
  name,
  memberId,
  triggerRef,
  children,
}: AccountMenuProps) {
  return (
    <MenuParts
      label={name}
      trigger={name}
      side="right"
      align="end"
      toolbarTrigger={
        <BaseMenu.Trigger
          ref={triggerRef}
          aria-label={name}
          className="flex shrink-0 cursor-pointer items-center justify-center rounded-sm"
        >
          <Avatar size="lg" memberId={memberId} name={name} decorative />
        </BaseMenu.Trigger>
      }
    >
      {children}
    </MenuParts>
  )
}
