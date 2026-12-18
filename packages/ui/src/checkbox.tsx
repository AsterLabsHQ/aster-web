import { Check, Minus } from '@aster/ui/icons'
import { Checkbox as BaseCheckbox } from '@base-ui/react/checkbox'
import { cva } from 'class-variance-authority'
import { useId } from 'react'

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

export function Checkbox({
  label,
  labelHidden = false,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled = false,
  inGrid = false,
}: CheckboxProps) {
  const id = useId()
  const indeterminate = isIndeterminate(checked)
  const rootChecked = checked === undefined ? undefined : checked === true
  const handleCheckedChange = wrapCheckedChange(onCheckedChange)

  const root = (
    <BaseCheckbox.Root
      id={id}
      tabIndex={inGrid || disabled ? -1 : 0}
      checked={rootChecked}
      defaultChecked={defaultChecked}
      indeterminate={indeterminate}
      disabled={disabled}
      onCheckedChange={handleCheckedChange}
      aria-label={labelHidden ? label : undefined}
      className="peer group inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-xs data-disabled:cursor-not-allowed data-disabled:opacity-60"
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
