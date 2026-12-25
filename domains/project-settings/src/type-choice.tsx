import { useMessages } from '@aster/i18n/project-settings'
import type { ItemType } from './api'
import { PartChoice } from './part-choice'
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
  return (
    <PartChoice
      label={t('fieldTypes')}
      placeholder={t('fieldTypesNone')}
      parts={types
        // Nobody can make items of the others any more.
        .filter((type) => type.disabled !== true || value.includes(type.id))
        .map((type) => ({
          id: type.id,
          name: type.name,
          icon: lookOfKind(kindOfType(type)).icon,
        }))}
      value={value}
      disabled={disabled}
      onChange={onChange}
    />
  )
}
