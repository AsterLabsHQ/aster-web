import { SearchSelect } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import { choiceOf, useSelectLabels } from './choices'

// Any number of the parts of the definition, such as the types that use a field.
export function PartChoice({
  label,
  placeholder,
  parts,
  value,
  error,
  disabled,
  onChange,
}: {
  readonly label: string
  readonly placeholder: string
  readonly parts: readonly {
    readonly id: string
    readonly name: string
    readonly icon?: IconName
    readonly disabled?: boolean
  }[]
  readonly value: readonly string[]
  readonly error?: string | undefined
  readonly disabled: boolean
  readonly onChange: (ids: readonly string[]) => void
}) {
  const labels = useSelectLabels()
  const choices = parts.map(({ id, name, icon, disabled: unavailable }) => ({
    ...choiceOf(id, name, icon),
    disabled: unavailable,
  }))
  return (
    <SearchSelect
      multiple
      allowClear
      label={label}
      placeholder={placeholder}
      items={choices}
      value={choices.filter(({ id }) => value.includes(id))}
      disabled={disabled}
      error={error}
      labels={labels}
      onValueChange={(chosen) => {
        onChange(chosen.map(({ id }) => id))
      }}
    />
  )
}
