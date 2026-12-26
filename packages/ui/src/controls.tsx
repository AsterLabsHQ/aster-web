import { Toolbar } from '@base-ui/react/toolbar'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { TooltipPortal } from './tooltip'
import type { IconName } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Input as BaseInput } from '@base-ui/react/input'
import { IconButtonControl, IconFace } from './icon-button'
import { cva } from 'class-variance-authority'
import {
  useContext,
  useId,
  type ComponentType,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import {
  FormBusyContext,
  FormControl,
  controlBox,
  useRequestedFocus,
} from './form-control'
import { keepComposition } from './input-focus'
import { useDelayedValue } from './use-delayed-value'
export { ErrorMessage } from './form-control'
import { Glyph } from './glyph'
import type { ButtonSize, ButtonVariant, OverlayTrigger } from './overlay-types'
import { SpinnerArc } from './spinner'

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
  // Where a dialog can put the focus when it closes.
  triggerRef?: RefObject<HTMLButtonElement | null> | undefined
  children: string
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName | undefined
  trailingIcon?: IconName | undefined
  type?: 'button' | 'submit'
  disabled?: boolean
  // For a button that is disabled only while its own work goes on.
  keepsFocus?: boolean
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
  triggerRef,
  children,
  variant = 'secondary',
  size = 'md',
  icon,
  trailingIcon,
  type = 'button',
  disabled = false,
  keepsFocus = false,
  onClick,
  testId,
}: ButtonProps) {
  const target = useRequestedFocus(focusRequest, triggerRef)
  return (
    <BaseButton
      ref={target}
      type={type}
      className={button({ variant, size })}
      disabled={disabled}
      focusableWhenDisabled={keepsFocus}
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

// Two APG buttons. Reading the list stays possible during a change to membership.
export function CountedToggle({
  icon,
  label,
  pressed,
  disabled,
  count,
  countLabel,
  onToggle,
  onCount,
  countRef,
}: {
  readonly icon: IconName
  readonly label: string
  readonly pressed: boolean
  readonly disabled: boolean
  readonly count: string
  readonly countLabel: string
  readonly onToggle: () => void
  readonly onCount: () => void
  readonly countRef?: ButtonProps['triggerRef']
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <IconButtonControl
        showLabel
        action={{
          icon,
          label,
          pressed,
          disabled,
          keepsFocus: true,
          onClick: onToggle,
        }}
      />
      <BaseButton
        ref={countRef}
        type="button"
        aria-label={countLabel}
        onClick={onCount}
        className={button({ variant: 'ghost', size: 'sm' })}
      >
        <span className="tabular-nums">{count}</span>
      </BaseButton>
    </span>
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

// A trailing button inside a list row that keeps focus while busy.
export function RowActionButton({
  attach,
  label,
  ariaLabel,
  description,
  expanded,
  busy,
  quiet = false,
  onFocus,
  onBlur,
  onClick,
}: {
  readonly attach?: (element: HTMLButtonElement | null) => void
  readonly label: string
  readonly ariaLabel?: string | undefined
  readonly description?: string | undefined
  readonly expanded?: boolean | undefined
  readonly busy: boolean
  // Stands below a list and not in a row.
  readonly quiet?: boolean
  readonly onFocus: () => void
  readonly onBlur: () => void
  readonly onClick: (event: MouseEvent<HTMLButtonElement>) => void
}) {
  return (
    <BaseButton
      ref={attach}
      type="button"
      disabled={busy}
      focusableWhenDisabled
      aria-busy={busy || undefined}
      aria-expanded={expanded}
      aria-label={ariaLabel}
      aria-describedby={description}
      onFocus={onFocus}
      onBlur={onBlur}
      onClick={onClick}
      className={
        quiet
          ? button({ variant: 'ghost', size: 'md' })
          : button({ variant: 'secondary', size: 'sm' })
      }
    >
      {label}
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
  // What Enter does instead of sending the form, such as going on to the next line of a list.
  onEnter?: (() => void) | undefined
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
  const busy = useContext(FormBusyContext)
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
    if (keepComposition(event)) return
    if (event.key === 'Enter' && input.onEnter) {
      event.preventDefault()
      input.onEnter()
    }
    if (!edit) return
    // The delayed value still waits for the end of the composition.
    if (edit.composing) event.stopPropagation()
    else if (event.key === 'Enter') edit.flush()
    if (event.key === 'Enter') event.preventDefault()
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
          onKeyDown={key}
          id={id}
          placeholder={input.placeholder}
          value={edit?.text ?? value}
          disabled={disabled}
          // Unlike a disabled field, it keeps the focus.
          readOnly={busy}
          onValueChange={edit?.change ?? onChange}
          aria-invalid={invalid}
          aria-describedby={description}
          className={controlBox({ size })}
        />
      )}
    </FormControl>
  )
}
