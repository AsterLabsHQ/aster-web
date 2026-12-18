import type { IconName } from '@aster/ui/icons'

export type ButtonVariant =
  'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'

export type ButtonSize = 'sm' | 'md' | 'lg'

export type IconButtonVariant = 'ghost' | 'outline'

export type IconButtonSize = 'xs' | 'sm' | 'md'

export type OverlaySide = 'top' | 'bottom' | 'left' | 'right'

export type OverlayAlign = 'start' | 'center' | 'end'

export type OverlayTrigger =
  | string
  | {
      label: string
      iconOnly?: false
      variant?: ButtonVariant
      size?: ButtonSize
      icon?: IconName | undefined
      trailingIcon?: IconName | undefined
      disabled?: boolean
    }
  | {
      icon: IconName
      label: string
      iconOnly: true
      variant?: IconButtonVariant
      size?: IconButtonSize
      disabled?: boolean
    }
