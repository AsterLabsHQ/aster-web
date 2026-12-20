import { Check, Minus } from '@aster/ui/icons'
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { cva } from 'class-variance-authority'
import { useId, type MouseEvent, type PointerEvent } from 'react'

const checkboxTarget = cva(
  'peer group inline-flex size-6 shrink-0 cursor-pointer items-center rounded-xs data-disabled:cursor-not-allowed data-disabled:opacity-60',
  { variants: { leading: { false: 'justify-center' } } },
)

const checkboxBox = cva(
  'inline-flex size-4 items-center justify-center rounded-xs border border-input bg-card text-primary-foreground group-data-checked:bg-primary group-data-indeterminate:bg-primary',
  {
    variants: {
      inGrid: {
        true: '',
        false: 'motion-safe:transition-colors motion-safe:duration-fast',
      },
    },
  },
)

export type CheckboxProps = (
  { label: string; labelHidden?: false } | { label: string; labelHidden: true }
) & {
  checked?: boolean | 'indeterminate' | undefined
  defaultChecked?: boolean | undefined
  onCheckedChange?: ((checked: boolean) => void) | undefined
  disabled?: boolean
  inGrid?: boolean
}

function isIndeterminate(checked: CheckboxProps['checked']): boolean {
  return checked === 'indeterminate'
}

function wrapCheckedChange(onCheckedChange: CheckboxProps['onCheckedChange']) {
  if (onCheckedChange === undefined) return undefined
  return (next: boolean) => {
    onCheckedChange(next)
  }
}

export function Checkbox(props: CheckboxProps) {
  return <CheckboxControl options={props} />
}

export function CheckboxControl({
  options,
  onGridToggle,
  leading = false,
}: {
  options: CheckboxProps
  onGridToggle?: (shift: boolean) => void
  leading?: boolean
}) {
  const {
    label,
    labelHidden = false,
    checked,
    defaultChecked,
    onCheckedChange,
    disabled = false,
    inGrid = false,
  } = options
  // A press activates the cell. With Shift it must leave the range of cells alone.
  function press(event: PointerEvent) {
    if (!event.shiftKey) return
    event.stopPropagation()
    event.preventDefault()
  }
  function toggle(event: MouseEvent) {
    if (!disabled) onGridToggle?.(event.shiftKey)
  }
  const id = useId()
  const indeterminate = isIndeterminate(checked)
  const rootChecked = checked === undefined ? undefined : checked === true
  const handleCheckedChange = wrapCheckedChange(onCheckedChange)

  const root = (
    <BaseCheckbox.Root
      id={id}
      onPointerDown={onGridToggle ? press : undefined}
      onClick={onGridToggle ? toggle : undefined}
      tabIndex={inGrid || disabled ? -1 : 0}
      checked={rootChecked}
      defaultChecked={defaultChecked}
      indeterminate={indeterminate}
      disabled={disabled}
      onCheckedChange={handleCheckedChange}
      aria-label={labelHidden ? label : undefined}
      className={checkboxTarget({ leading })}
    >
      <span className={checkboxBox({ inGrid })}>
        <BaseCheckbox.Indicator className="inline-flex items-center justify-center">
          {indeterminate ? <Minus size="xs" /> : <Check size="xs" />}
        </BaseCheckbox.Indicator>
      </span>
    </BaseCheckbox.Root>
  )
  if (labelHidden) return root
  return (
    <label
      htmlFor={id}
      className="inline-flex min-h-6 cursor-pointer items-center gap-1 select-none has-data-disabled:cursor-not-allowed"
    >
      {root}
      <span className="text-body text-foreground peer-data-disabled:opacity-60">
        {label}
      </span>
    </label>
  )
}
