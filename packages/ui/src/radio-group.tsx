import { Radio } from '@base-ui/react/radio'
import { RadioGroup as BaseRadioGroup } from '@base-ui/react/radio-group'
import { cva } from 'class-variance-authority'
import { useId, type ReactNode } from 'react'
import { ChoiceBox, ChoiceText } from './choice'
import { FormControl } from './form-control'

type RadioOption<V extends string> = {
  readonly value: V
  readonly label: string
  readonly description?: string
  readonly icon?: ReactNode
  readonly unavailable?: string
}

export type RadioGroupProps<V extends string> = {
  readonly label: string
  readonly labelHidden?: boolean
  readonly value: V | undefined
  readonly onValueChange: (value: V) => void
  readonly options: readonly RadioOption<V>[]
  readonly layout?: 'list' | 'cards'
  readonly error?: string
  readonly disabled?: boolean
}

const row = cva('group flex min-h-6 min-w-0 items-start text-body', {
  variants: {
    card: {
      true: 'rounded-md border border-border bg-card p-3 data-checked:border-selected-foreground data-checked:bg-selected',
      false: 'rounded-xs py-0.5',
    },
  },
})

function Option({
  option,
  layout,
}: {
  option: RadioOption<string>
  layout: NonNullable<RadioGroupProps<string>['layout']>
}) {
  const card = layout === 'cards'
  const labelId = useId()
  const descriptionId = useId()
  const description = option.unavailable ?? option.description
  const indicator = (
    <ChoiceBox layout={layout}>
      <span className="size-1.5 scale-85 rounded-full bg-primary-foreground opacity-0 transition-[opacity,scale] duration-fast group-data-checked:scale-100 group-data-checked:opacity-100 motion-reduce:transition-opacity" />
    </ChoiceBox>
  )
  return (
    <Radio.Root
      data-choice=""
      value={option.value}
      aria-labelledby={labelId}
      aria-describedby={description === undefined ? undefined : descriptionId}
      disabled={option.unavailable !== undefined}
      className={row({ card })}
    >
      {!card && indicator}
      {option.icon !== undefined && (
        <span
          aria-hidden="true"
          className="mt-0.5 shrink-0 group-data-disabled:opacity-60"
        >
          {option.icon}
        </span>
      )}
      <ChoiceText
        labelId={labelId}
        label={option.label}
        description={description}
        descriptionId={descriptionId}
      />
      {card && indicator}
    </Radio.Root>
  )
}

export function RadioGroup<V extends string>({
  label,
  labelHidden,
  value,
  onValueChange,
  options,
  layout = 'list',
  error,
  disabled,
}: RadioGroupProps<V>) {
  const cards = layout === 'cards'
  function change(next: V | null) {
    if (next !== null) onValueChange(next)
  }
  return (
    <FormControl group label={label} labelHidden={labelHidden} error={error}>
      {({ labelId, invalid, description }) => (
        <div data-radio-frame={cards || undefined}>
          <BaseRadioGroup<V | null>
            data-radio-cards={cards ? options.length : undefined}
            aria-labelledby={labelId}
            aria-invalid={invalid}
            aria-describedby={description}
            value={value ?? null}
            onValueChange={change}
            disabled={disabled}
            className="grid gap-2"
          >
            {options.map((option) => (
              <Option key={option.value} option={option} layout={layout} />
            ))}
          </BaseRadioGroup>
        </div>
      )}
    </FormControl>
  )
}
