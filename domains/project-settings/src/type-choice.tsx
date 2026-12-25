import { useMessages } from '@aster/i18n/project-settings'
import { SearchSelect } from '@aster/ui'
import type { ItemType } from './api'
import { choiceOf, useSelectLabels } from './choices'
import { kindOfType, lookOfKind } from './types/kinds'

// The types that use a part of the definition.
export function TypeChoice({
  types,
  value,
  disabled,
  onChange,
}: {
  readonly types: readonly ItemType[]
  readonly value: readonly string[]
  readonly disabled: boolean
  readonly onChange: (typeIds: readonly string[]) => void
}) {
  const t = useMessages()
  const labels = useSelectLabels()
  const choices = types
    // Nobody can make items of the others any more.
    .filter((type) => type.disabled !== true || value.includes(type.id))
    .map((type) =>
      choiceOf(type.id, type.name, lookOfKind(kindOfType(type)).icon),
    )
  return (
    <SearchSelect
      multiple
      allowClear
      label={t('fieldTypes')}
      placeholder={t('fieldTypesNone')}
      items={choices}
      value={choices.filter(({ id }) => value.includes(id))}
      disabled={disabled}
      labels={labels}
      onValueChange={(chosen) => {
        onChange(chosen.map(({ id }) => id))
      }}
    />
  )
}
