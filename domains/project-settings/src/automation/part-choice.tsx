import { useMessages } from '@aster/i18n/automation'
import { SearchSelect, optionHue, type Choice } from '@aster/ui'
import { choiceOf, useSelectLabels } from '../choices'

type Named = {
  readonly id: string
  readonly name: string
  readonly color?: string
}

// A referenced item can disappear while the rule is open. Keep it until replaced.
export function partChoices(
  parts: readonly Named[],
  ids: readonly string[],
  unavailable: string,
) {
  const items: Choice[] = parts.map(({ id, name, color }) => ({
    ...choiceOf(id, name),
    hue: optionHue(color),
  }))
  const selected = ids.map((id) => {
    const found = items.find((item) => item.id === id)
    if (found) return found
    const missing = { ...choiceOf(id, unavailable), disabled: true }
    items.push(missing)
    return missing
  })
  return { items, selected }
}

export function PartChoice({
  label,
  parts,
  value,
  disabled,
  prompt,
  showErrors,
  onChange,
  optional = false,
}: {
  readonly label: string
  readonly parts: readonly Named[]
  readonly value: string | undefined
  readonly disabled: boolean
  readonly prompt: string
  readonly showErrors: boolean
  readonly onChange: (id: string) => void
  readonly optional?: boolean
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const { items, selected } = partChoices(
    parts,
    value !== undefined && value !== '' ? [value] : [],
    t('partUnavailable'),
  )
  const missing =
    value !== undefined && value !== '' && !parts.some(({ id }) => id === value)
  return (
    <SearchSelect
      label={label}
      items={items}
      labels={labels}
      value={selected[0] ?? null}
      disabled={disabled}
      allowClear={optional}
      placeholder={prompt}
      error={
        missing
          ? t('partUnavailable')
          : !optional && (value === undefined || value === '') && showErrors
            ? prompt
            : undefined
      }
      onValueChange={(choice) => {
        const id = choice?.id ?? ''
        if ((choice || optional) && id !== value) onChange(id)
      }}
    />
  )
}
