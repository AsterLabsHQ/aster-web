import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect, Select, optionHue, type Choice } from '@aster/ui'
import type { Field } from '../api'
import { choiceOf, useSelectLabels } from '../choices'
import { answersOf } from '../forms/asked'
import {
  availableOptions,
  flagOf,
  optionIds,
  type DefaultInput,
} from './values'

export type ValueControl = {
  readonly field: Field
  readonly input: DefaultInput | undefined
  readonly placeholder?: string
  readonly error: string | undefined
  readonly disabled: boolean
  readonly focusRequest: object | undefined
  readonly onChange: (value: DefaultInput | undefined) => void
}

export function Flag({
  field,
  input,
  placeholder,
  error,
  disabled,
  focusRequest,
  onChange,
}: ValueControl) {
  const t = useMessages()
  const flags = answersOf(field, { yes: t('itemsYes'), no: t('itemsNo') })
  return (
    <Select
      label={field.name}
      value={String(flagOf(input) ?? '')}
      options={[
        { value: '', label: placeholder ?? t('defaultNone') },
        ...flags.map(({ equals, label }) => ({ value: String(equals), label })),
      ]}
      error={error}
      disabled={disabled}
      focusRequest={focusRequest}
      onValueChange={(value) => {
        onChange(flags.find(({ equals }) => String(equals) === value)?.equals)
      }}
    />
  )
}

// A choice can disappear while the dialog is open. Keep it removable in the picker.
function pickerChoices(
  field: Field,
  input: DefaultInput | undefined,
  unavailable: string,
) {
  const items: Choice[] = availableOptions(field).map(
    ({ id, label, color }) => ({
      ...choiceOf(id, label),
      hue: optionHue(color),
    }),
  )
  const selected = Array.from(new Set(optionIds(input)), (id) => {
    const item = items.find((option) => option.id === id)
    if (item) return item
    const missing = { ...choiceOf(id, unavailable), disabled: true }
    items.push(missing)
    return missing
  })
  return { items, selected }
}

export function Options({
  control: {
    field,
    input,
    placeholder,
    error,
    disabled,
    focusRequest,
    onChange,
  },
  multiple,
}: {
  readonly control: ValueControl
  readonly multiple: boolean
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { items, selected } = pickerChoices(
    field,
    input,
    t('defaultUnavailable'),
  )
  if (!multiple)
    return (
      <SearchSelect
        allowClear
        label={field.name}
        placeholder={placeholder ?? t('defaultNone')}
        items={items}
        labels={labels}
        value={selected[0] ?? null}
        error={error}
        disabled={disabled}
        focusRequest={focusRequest}
        onValueChange={(choice) => {
          onChange(choice?.id)
        }}
      />
    )
  return (
    <SearchSelect
      allowClear
      multiple
      label={field.name}
      placeholder={placeholder ?? t('defaultNone')}
      items={items}
      labels={labels}
      value={selected}
      error={error}
      disabled={disabled}
      focusRequest={focusRequest}
      onValueChange={(chosen) => {
        onChange(chosen.length === 0 ? undefined : chosen.map(({ id }) => id))
      }}
    />
  )
}
