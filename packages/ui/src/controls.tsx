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
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { FormControl, controlBox, useRequestedFocus } from './form-control'
import { imeConfirmation, isNativeComposing } from './grid-editor'
import { useDelayedValue } from './use-delayed-value'
export { ErrorMessage } from './form-control'
import { Glyph } from './glyph'
import type { ButtonSize, ButtonVariant, OverlayTrigger } from './overlay-types'
import { Spinner, SpinnerArc } from './spinner'
import { cn } from './cn'
import { DialogScrim } from './scrim'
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

export const button = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center rounded-sm font-medium data-disabled:cursor-not-allowed data-disabled:opacity-60 motion-safe:transition-colors motion-safe:duration-fast',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-secondary-hover',
        outline: 'border border-border bg-card text-foreground hover:bg-accent',
        ghost: 'text-foreground hover:bg-accent',
        selected:
          'bg-selected text-selected-foreground hover:bg-selected-hover',
        destructive:
          'bg-destructive text-destructive-foreground hover:bg-destructive-hover',
      },
      size: {
        sm: 'h-control-sm gap-1 px-2.5 text-body',
        md: 'h-control-md gap-1.5 px-3.5 text-body',
        lg: 'h-control-lg gap-1.5 px-4 text-body-lg',
      },
      wide: { true: 'w-full', false: '' },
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
  ref?: RefObject<HTMLButtonElement | null> | undefined
  className: string
  disabled?: boolean
  'aria-label'?: string
  children: ReactNode
}>

export function ActionTrigger({
  Trigger,
  trigger,
  triggerRef,
}: {
  Trigger: TriggerPart
  triggerRef?: RefObject<HTMLButtonElement | null> | undefined
  trigger: OverlayTrigger
}) {
  if (typeof trigger === 'string')
    return (
      <Trigger ref={triggerRef} className={button()}>
        {trigger}
      </Trigger>
    )
  if (trigger.iconOnly === true)
    return (
      <Trigger
        ref={triggerRef}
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
      ref={triggerRef}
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
  focusRequest?: object | undefined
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
  const reason = useId()
  return (
    <BaseTooltip.Root disabled={hint === undefined}>
      <BaseTooltip.Trigger
        render={
          <Toolbar.Button
            ref={attach}
            disabled={disabled}
            aria-describedby={hint === undefined ? undefined : reason}
            onFocus={onFocus}
            onClick={onSelect}
            className={button({ size: 'sm', variant: 'ghost' })}
          >
            <ActionContent label={label} icon={icon} />
          </Toolbar.Button>
        }
      />
      {hint !== undefined && (
        <>
          <span id={reason} className="hidden">
            {hint}
          </span>
          <TooltipPortal content={hint} />
        </>
      )}
    </BaseTooltip.Root>
  )
}

export function Button({
  focusRequest,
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
  const target = useRequestedFocus<HTMLButtonElement>(focusRequest)
  return (
    <BaseButton
      ref={target}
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

// Sends the form that it stands in. It keeps the focus while the form is sent.
export function SubmitButton({
  label,
  busyLabel,
}: {
  label: string
  busyLabel: string | undefined
}) {
  const busy = busyLabel !== undefined
  return (
    <BaseButton
      type="submit"
      disabled={busy}
      focusableWhenDisabled
      className={button({ variant: 'primary', size: 'lg', wide: true })}
    >
      {busy && <SpinnerArc size="sm" />}
      <span>{busyLabel ?? label}</span>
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

type InputProps = {
  label: string
  labelHidden?: boolean
  error?: string | undefined
  value: string
  onChange: (value: string) => void
  size?: 'sm' | 'md' | 'lg'
  disabled?: boolean
  focusRequest?: object | undefined
}

export function Input(
  props: InputProps & {
    delay?: {
      closed: boolean
      validate?: (value: string) => string | undefined
    }
  },
) {
  if (props.delay) return <DelayedInput input={props} delay={props.delay} />
  return <InputControl input={props} />
}

function useInputEdit(input: InputProps, closed: boolean) {
  return useDelayedValue({
    value: input.value,
    onValueChange: input.onChange,
    commitOnClose: closed,
  })
}
function DelayedInput({
  input,
  delay,
}: {
  input: InputProps
  delay: { closed: boolean; validate?: (value: string) => string | undefined }
}) {
  const edit = useInputEdit(input, delay.closed)
  return <InputControl input={input} edit={edit} validate={delay.validate} />
}

function InputControl({
  input,
  edit,
  validate,
}: {
  input: InputProps & { placeholder?: string }
  edit?: ReturnType<typeof useDelayedValue>
  validate?: ((value: string) => string | undefined) | undefined
}) {
  const target = useRequestedFocus<HTMLInputElement>(input.focusRequest)
  const {
    label,
    labelHidden,
    error,
    value,
    onChange,
    size = 'lg',
    disabled,
  } = input
  function key(event: KeyboardEvent<HTMLInputElement>) {
    if (
      edit?.composing === true ||
      isNativeComposing(event) ||
      imeConfirmation(event)
    )
      event.stopPropagation()
    else if (event.key === 'Enter') {
      event.preventDefault()
      edit?.flush()
    }
  }
  return (
    <FormControl
      label={label}
      labelHidden={labelHidden}
      error={
        edit
          ? edit.text === value && !edit.composing
            ? validate?.(value)
            : undefined
          : error
      }
    >
      {({ id, invalid, description }) => (
        <BaseInput
          ref={target}
          onCompositionStart={edit?.start}
          onCompositionEnd={edit?.end}
          onBlur={edit?.flush}
          onKeyDown={edit && key}
          id={id}
          placeholder={input.placeholder}
          value={edit?.text ?? value}
          disabled={disabled}
          onValueChange={edit?.change ?? onChange}
          aria-invalid={invalid}
          aria-describedby={description}
          className={controlBox({ size })}
        />
      )}
    </FormControl>
  )
}

export function DialogFrame({
  leading,
  title,
  description,
  children,
  size = 'question',
  initialFocus,
  finalFocus,
}: {
  leading?: ReactNode
  size?: 'question' | 'form'
  title: string
  description: string
  children: ReactNode
  initialFocus?: RefObject<HTMLElement | null>
  finalFocus?: RefObject<HTMLElement | null> | undefined
}) {
  const { host } = useScope()
  return (
    <BaseDialog.Portal container={host}>
      <DialogScrim />
      <BaseDialog.Popup
        initialFocus={initialFocus}
        finalFocus={finalFocus}
        className={cn(
          'fixed top-1/2 left-1/2 z-dialog w-11/12 -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-popover-foreground shadow-floating transition-[opacity,scale] duration-slow ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100',
          size === 'question'
            ? 'grid max-w-sm'
            : 'flex max-h-11/12 max-w-md flex-col',
        )}
      >
        {leading}
        <BaseDialog.Title className="text-title-lg">{title}</BaseDialog.Title>
        <BaseDialog.Description className="text-body-lg text-muted-foreground">
          {description}
        </BaseDialog.Description>
        {children}
      </BaseDialog.Popup>
    </BaseDialog.Portal>
  )
}

export function DialogAction({
  target,
  variant = 'secondary',
  label,
  disabled,
  pending,
  submit = false,
  onClick,
}: {
  target: RefObject<HTMLButtonElement | null>
  variant?: 'secondary' | 'primary' | 'destructive'
  label: string
  disabled: boolean
  pending?: string | undefined
  // Sends the form that it stands in.
  submit?: boolean
  onClick?: () => void
}) {
  return (
    <BaseButton
      ref={target}
      type={submit ? 'submit' : 'button'}
      disabled={disabled}
      focusableWhenDisabled
      aria-busy={pending !== undefined || undefined}
      aria-label={pending}
      className={button({ variant, size: 'md' })}
      onClick={onClick}
    >
      <span
        className={pending === undefined ? 'truncate' : 'invisible truncate'}
      >
        {label}
      </span>
      {pending !== undefined && (
        <span className="absolute">
          <Spinner size="sm" label={pending} />
        </span>
      )}
    </BaseButton>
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
  return (
    <BaseDialog.Root>
      <BaseDialog.Trigger
        className={button({ variant: 'primary', size: 'md' })}
      >
        {trigger}
      </BaseDialog.Trigger>
      <DialogFrame leading={<Brand />} title={title} description={description}>
        <BaseDialog.Close
          className={button({ variant: 'secondary', size: 'md' })}
        >
          {close}
        </BaseDialog.Close>
      </DialogFrame>
    </BaseDialog.Root>
  )
}
