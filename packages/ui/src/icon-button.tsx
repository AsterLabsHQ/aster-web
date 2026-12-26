import { Toolbar } from '@base-ui/react/toolbar'
import { Drawer } from '@base-ui/react/drawer'
import { Menu as BaseMenu } from '@base-ui/react/menu'
import type { IconName } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import type { KeyboardEvent, MouseEvent, Ref } from 'react'
import { Glyph } from './glyph'
import { useRequestedFocus } from './form-control'
import type { IconButtonSize, IconButtonVariant } from './overlay-types'
import { TooltipPortal } from './tooltip'

export type IconButtonProps = {
  focusRequest?: object | undefined
  icon: IconName
  label: string
  variant?: IconButtonVariant
  size?: IconButtonSize
  pressed?: boolean | undefined
  disabled?: boolean
  // Its own press can disable it. The focus stays on it then.
  keepsFocus?: boolean
  onClick?: ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  tooltip?: boolean
}

const iconButton = cva(
  'inline-flex items-center justify-center rounded-sm motion-safe:transition-colors motion-safe:duration-fast',
  {
    variants: {
      variant: {
        ghost: '',
        outline: '',
      },
      muted: { true: '', false: '' },
      size: {
        xs: 'size-control-xs',
        sm: 'size-control-sm',
        md: 'size-control-md',
        caption: 'h-control-sm gap-1 px-2.5 text-body font-medium',
      },
      pressed: {
        true: 'border-2 border-selected-foreground bg-selected text-selected-foreground group-hover:bg-selected-hover',
        false: 'group-hover:bg-accent',
      },
    },
    compoundVariants: [
      {
        variant: 'ghost',
        size: 'caption',
        pressed: false,
        class: 'border-2 border-transparent',
      },
      {
        variant: 'ghost',
        pressed: false,
        muted: false,
        class: 'text-foreground',
      },
      {
        variant: 'ghost',
        pressed: false,
        muted: true,
        class: 'text-muted-foreground hover:text-foreground',
      },
      {
        variant: 'outline',
        pressed: false,
        class: 'border border-border bg-card text-foreground',
      },
    ],
  },
)

const target =
  'group inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm data-disabled:cursor-not-allowed data-disabled:opacity-60'

export function IconFace({
  icon,
  size = 'sm',
  variant = 'ghost',
  pressed = false,
  muted = false,
}: {
  icon: IconName
  size?: IconButtonSize
  variant?: IconButtonVariant
  muted?: boolean
  pressed?: boolean | undefined
}) {
  return (
    <span className={iconButton({ variant, size, pressed, muted })}>
      <Glyph name={icon} size={size} />
    </span>
  )
}

export function ToolbarIcon({
  onFocus,
  label,
  disabled,
  attach,
  onClear,
  icon,
  pressed,
}: {
  icon: IconName
  pressed?: boolean
  label: string
  disabled: boolean
  attach?: React.Ref<HTMLButtonElement>
  onClear?: () => void
  onFocus?: (() => void) | undefined
}) {
  if (!onClear)
    return (
      <BaseMenu.Trigger
        aria-label={label}
        render={
          <Toolbar.Button ref={attach} disabled={disabled} className={target}>
            <IconFace icon={icon} />
          </Toolbar.Button>
        }
      />
    )
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger
        render={
          <Toolbar.Button
            ref={attach}
            disabled={disabled}
            aria-label={label}
            aria-pressed={pressed}
            onClick={onClear}
            onFocus={onFocus}
            className={target}
          >
            <IconFace icon={icon} pressed={pressed} />
          </Toolbar.Button>
        }
      />
      <TooltipPortal content={label} />
    </BaseTooltip.Root>
  )
}

export function IconButton(props: IconButtonProps) {
  const target = useRequestedFocus<HTMLButtonElement>(props.focusRequest)
  return <IconButtonControl action={props} attach={target} />
}

export function DrawerCloseIcon({ label }: { label: string }) {
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger
        render={<Drawer.Close />}
        aria-label={label}
        className={target}
      >
        <IconFace icon="X" />
      </BaseTooltip.Trigger>
      <TooltipPortal content={label} />
    </BaseTooltip.Root>
  )
}

export function IconButtonControl({
  action,
  showLabel = false,
  tabIndex,
  onFocus,
  onBlur,
  onKeyDown,
  attach,
  description,
  invalid,
  muted = false,
}: {
  tabIndex?: 0 | -1
  onFocus?: () => void
  onBlur?: () => void
  onKeyDown?: (event: KeyboardEvent) => void
  action: IconButtonProps
  showLabel?: boolean
  attach?: Ref<HTMLButtonElement>
  description?: string | undefined
  invalid?: boolean
  muted?: boolean
}) {
  const {
    icon,
    label,
    variant = 'ghost',
    size = 'sm',
    pressed: pressedProp,
    disabled = false,
    keepsFocus = false,
    onClick,
    tooltip = true,
  } = action
  const pressed = pressedProp === true
  const glyph = showLabel ? (
    <span className={iconButton({ variant, size: 'caption', pressed, muted })}>
      <Glyph name={icon} size={size} />
      <span data-counted-label="">{label}</span>
    </span>
  ) : (
    <IconFace
      icon={icon}
      size={size}
      variant={variant}
      muted={muted}
      pressed={pressed}
    />
  )
  if (keepsFocus && tooltip)
    return (
      <BaseTooltip.Root>
        <BaseTooltip.Trigger
          render={
            <BaseButton
              ref={attach}
              // Safari gives a button the focus on a click only if it has one.
              tabIndex={tabIndex ?? 0}
              onFocus={onFocus}
              onBlur={onBlur}
              onKeyDown={onKeyDown}
              aria-describedby={description}
              aria-invalid={invalid}
              disabled={disabled}
              focusableWhenDisabled
              aria-label={label}
              aria-pressed={pressedProp}
              onClick={onClick}
              className={target}
            >
              {glyph}
            </BaseButton>
          }
        />
        <TooltipPortal content={label} />
      </BaseTooltip.Root>
    )
  if (!tooltip || disabled) {
    return (
      <BaseButton
        ref={attach}
        tabIndex={tabIndex}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        aria-describedby={description}
        aria-invalid={invalid}
        type="button"
        disabled={disabled}
        focusableWhenDisabled={keepsFocus}
        onClick={onClick}
        aria-label={label}
        aria-pressed={pressedProp}
        className={target}
      >
        {glyph}
      </BaseButton>
    )
  }
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger
        ref={attach}
        tabIndex={tabIndex}
        onFocus={onFocus}
        onBlur={onBlur}
        onKeyDown={onKeyDown}
        aria-describedby={description}
        aria-invalid={invalid}
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-pressed={pressedProp}
        className={target}
      >
        {glyph}
      </BaseTooltip.Trigger>
      <TooltipPortal content={label} />
    </BaseTooltip.Root>
  )
}
