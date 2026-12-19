import { Toolbar } from '@base-ui/react/toolbar'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { TooltipPortal } from './tooltip'
import type { IconName } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Dialog as BaseDialog } from '@base-ui/react/dialog'
import { Input as BaseInput } from '@base-ui/react/input'
import { IconFace } from './icon-button'
import { cva } from 'class-variance-authority'
import {
  useId,
  type ComponentType,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { Glyph } from './glyph'
import type { ButtonSize, ButtonVariant, OverlayTrigger } from './overlay-types'
import { useScope } from './scope'

export { Scope } from './scope'

export function Brand() {
  return (
    <svg
      aria-hidden="true"
      data-testid="brand"
      className="size-(--row-h) rounded-lg bg-primary text-primary-foreground"
      viewBox="0 0 40 40"
    >
      <path
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        d="M20 8v24M8 20h24M11.5 11.5l17 17m0-17-17 17"
      />
    </svg>
  )
}

const button = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-sm font-medium data-disabled:cursor-not-allowed data-disabled:opacity-60 motion-safe:transition-colors motion-safe:duration-fast',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary-hover',
        outline: 'border border-border bg-card text-foreground hover:bg-accent',
        ghost: 'text-foreground hover:bg-accent',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive-hover',
      },
      size: {
        sm: 'h-control-sm gap-1 px-2.5 text-body',
        md: 'h-control-md gap-1.5 px-3.5 text-body',
        lg: 'h-control-lg gap-1.5 px-4 text-body-lg',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

type TextAction = Exclude<OverlayTrigger, string | { iconOnly: true }>

function ActionContent({ label, icon, trailingIcon, size = 'sm' }: TextAction) {
  const glyph = size === 'sm' ? 'sm' : 'md'
  return (
    <>
      {icon !== undefined && <Glyph name={icon} size={glyph} />}
      <span>{label}</span>
      {trailingIcon !== undefined && <Glyph name={trailingIcon} size={glyph} />}
    </>
  )
}

type TriggerPart = ComponentType<{
  className: string
  disabled?: boolean
  'aria-label'?: string
  children: ReactNode
}>

export function ActionTrigger({
  Trigger,
  trigger,
}: {
  Trigger: TriggerPart
  trigger: OverlayTrigger
}) {
  if (typeof trigger === 'string')
    return <Trigger className={button()}>{trigger}</Trigger>
  if (trigger.iconOnly === true)
    return (
      <Trigger
        disabled={trigger.disabled ?? false}
        aria-label={trigger.label}
        className="group inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm data-disabled:cursor-not-allowed data-disabled:opacity-60"
      >
        <IconFace
          icon={trigger.icon}
          size={trigger.size ?? 'sm'}
          variant={trigger.variant ?? 'ghost'}
        />
      </Trigger>
    )
  const { variant = 'secondary', size = 'md' } = trigger
  return (
    <Trigger
      disabled={trigger.disabled ?? false}
      className={button({ variant, size })}
    >
      <ActionContent
        label={trigger.label}
        size={size}
        icon={trigger.icon}
        trailingIcon={trigger.trailingIcon}
      />
    </Trigger>
  )
}

export type ButtonProps = {
  children: string
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName | undefined
  trailingIcon?: IconName | undefined
  type?: 'button' | 'submit'
  disabled?: boolean
  onClick?: ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
  testId?: string | undefined
}

export function ToolbarAction({
  label,
  icon,
  disabled,
  hint,
  onFocus,
  onSelect,
  attach,
}: {
  label: string
  icon: IconName
  disabled: boolean
  hint: string | undefined
  onFocus: () => void
  onSelect: () => void
  attach: React.Ref<HTMLButtonElement> | undefined
}) {
  return (
    <BaseTooltip.Root disabled={hint === undefined}>
      <BaseTooltip.Trigger
        render={
          <Toolbar.Button
            ref={attach}
            disabled={disabled}
            onFocus={onFocus}
            onClick={onSelect}
            className={button({ size: 'sm', variant: 'ghost' })}
          >
            <ActionContent label={label} icon={icon} />
          </Toolbar.Button>
        }
      />
      {hint !== undefined && <TooltipPortal content={hint} />}
    </BaseTooltip.Root>
  )
}

export function Button({
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  trailingIcon,
  type = 'button',
  disabled = false,
  onClick,
  testId,
}: ButtonProps) {
  return (
    <BaseButton
      type={type}
      className={button({ variant, size })}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
    >
      <ActionContent
        label={children}
        icon={icon}
        trailingIcon={trailingIcon}
        size={size}
      />
    </BaseButton>
  )
}

export function CancelButton({
  children,
  onCancel,
}: {
  children: string
  onCancel: () => void
}) {
  function key(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault()
      onCancel()
    }
  }
  return (
    <BaseButton
      type="button"
      className={button({ size: 'sm' })}
      onClick={onCancel}
      onKeyDown={key}
    >
      {children}
    </BaseButton>
  )
}

export function ErrorMessage({
  children,
  id,
}: {
  children: ReactNode
  id?: string
}) {
  return (
    <p id={id} className="font-medium text-destructive-text" role="alert">
      {children}
    </p>
  )
}

export function Input({
  label,
  error,
  value,
  onChange,
}: {
  label: string
  error?: string
  value: string
  onChange: (value: string) => void
}) {
  const invalid = Boolean(error)
  const errorId = useId()
  const inputId = useId()
  return (
    <div className="grid gap-2">
      <label htmlFor={inputId} className="font-medium">
        {label}
      </label>
      <BaseInput
        id={inputId}
        value={value}
        onValueChange={onChange}
        aria-invalid={invalid}
        aria-describedby={invalid ? errorId : undefined}
        className="h-control-lg rounded-sm border border-input bg-card px-3 text-card-foreground placeholder:text-placeholder aria-invalid:border-invalid"
      />
      {invalid && <ErrorMessage id={errorId}>{error}</ErrorMessage>}
    </div>
  )
}

export function Dialog({
  trigger,
  title,
  description,
  close,
}: {
  trigger: string
  title: string
  description: string
  close: string
}) {
  const { host } = useScope()
  return (
    <BaseDialog.Root>
      <BaseDialog.Trigger
        className={button({ variant: 'primary', size: 'md' })}
      >
        {trigger}
      </BaseDialog.Trigger>
      <BaseDialog.Portal container={host}>
        <BaseDialog.Backdrop className="fixed inset-0 z-dialog bg-scrim transition-opacity duration-slow ease-enter data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast" />
        <BaseDialog.Popup className="fixed top-1/2 left-1/2 z-dialog grid w-11/12 max-w-sm -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-popover-foreground shadow-floating transition-[opacity,scale] duration-slow ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100">
          <Brand />
          <BaseDialog.Title className="text-title-lg">{title}</BaseDialog.Title>
          <BaseDialog.Description className="text-body-lg text-muted-foreground">
            {description}
          </BaseDialog.Description>
          <BaseDialog.Close
            className={button({ variant: 'secondary', size: 'md' })}
          >
            {close}
          </BaseDialog.Close>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  )
}
