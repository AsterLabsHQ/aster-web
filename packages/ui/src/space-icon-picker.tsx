import type { IconName } from '@aster/ui/icons'
import { Radio } from '@base-ui/react/radio'
import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group'
import { FormControl } from './form-control'
import { SpaceIcon } from './type-icon'

export type SpaceIconOption<V extends string> = {
  readonly value: V
  readonly icon: IconName
  readonly label: string
}

export type SpaceIconPickerProps<V extends string> = {
  readonly label: string
  readonly labelHidden?: boolean
  readonly value: V | undefined
  readonly onValueChange: (value: V) => void
  readonly options: readonly SpaceIconOption<V>[]
  readonly disabled?: boolean
  readonly error?: string | undefined
}

// APG radio group of wrapping square tiles for choosing a space icon.
export function SpaceIconPicker<V extends string>({
  label,
  labelHidden,
  value,
  onValueChange,
  options,
  disabled,
  error,
}: SpaceIconPickerProps<V>) {
  function change(next: V | null) {
    if (next !== null) onValueChange(next)
  }
  return (
    <FormControl group label={label} labelHidden={labelHidden} error={error}>
      {({ labelId, invalid, description }) => (
        <BaseRadioGroup<V | null>
          data-radio-cards=""
          aria-labelledby={labelId}
          aria-invalid={invalid}
          aria-describedby={description}
          value={value ?? null}
          onValueChange={change}
          disabled={disabled}
          className="flex flex-wrap gap-2"
        >
          {options.map((option) => (
            <Radio.Root
              key={option.value}
              data-choice=""
              value={option.value}
              aria-label={option.label}
              className="inline-flex size-control-lg items-center justify-center rounded-md border border-border bg-card data-checked:border-selected-foreground data-checked:bg-selected data-disabled:opacity-60"
            >
              <SpaceIcon icon={option.icon} />
            </Radio.Root>
          ))}
        </BaseRadioGroup>
      )}
    </FormControl>
  )
}
