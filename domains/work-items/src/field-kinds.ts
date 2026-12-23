import type { GridOptionChoice } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import type { IconName } from '@aster/ui/icons'
import { isAmount, isWebAddress } from './numbers'
import type { WorkItemField, WorkItemSchema } from './types'

export function fieldOf({ fields }: WorkItemSchema, id: string | undefined) {
  return fields.find((field) => field.id === id)
}

export function fieldIcon(
  { id, type }: WorkItemField,
  { priority }: WorkItemSchema['roles'],
): IconName {
  switch (type.kind) {
    case 'text':
      return type.format === 'link' ? 'Link' : 'FileText'
    case 'number':
      return 'Hash'
    case 'options':
      if (type.multiple) return 'Bookmark'
      return id === priority ? 'Flag' : 'List'
    case 'person':
      return 'User'
    case 'date':
    case 'dateRange':
      return 'Calendar'
    case 'flag':
      return 'SquareCheck'
  }
}

// How a number, a yes or no and an error of a field read.
export function useFieldTexts() {
  const t = useMessages()
  const flags = {
    on: { id: 'on', label: t('itemsYes'), hue: 'green' },
    off: { id: 'off', label: t('itemsNo'), hue: 'gray' },
  } as const satisfies Record<string, GridOptionChoice>
  function amount(field: WorkItemField, value: string) {
    if (field.type.kind !== 'number') return value
    switch (field.type.unit) {
      case 'hours':
        return t('itemsHours', { hours: value })
      case 'percent':
        return t('itemsPercent', { percent: value })
      case undefined:
        return value
    }
  }
  function validate({ type, name, required }: WorkItemField) {
    return (value: string) => {
      if (value.trim() === '')
        return required === true
          ? t('itemsRequired', { field: name })
          : undefined
      if (type.kind === 'text')
        return type.format === 'link' && !isWebAddress(value.trim())
          ? t('itemsLinkInvalid')
          : undefined
      if (type.kind !== 'number' || isAmount(value.trim(), type.unit))
        return undefined
      switch (type.unit) {
        case 'hours':
          return t('itemsEstimateInvalid')
        case 'percent':
          return t('itemsPercentInvalid')
        case undefined:
          return t('itemsNumberInvalid')
      }
    }
  }
  return { flags, amount, validate }
}
