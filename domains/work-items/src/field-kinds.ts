import { bytes } from '@aster/editor'
import type { GridOptionChoice } from '@aster/grid'
import { useMessages } from '@aster/i18n'
import type { IconName } from '@aster/ui/icons'
import { isAmount, isWebAddress } from './numbers'
import type { WorkItemField, WorkItemSchema } from './types'

export function fieldOf({ fields }: WorkItemSchema, id: string | undefined) {
  return fields.find((field) => field.id === id)
}

// What the server keeps of a formatted text.
export const maxTextBytes = 32_768

export function toTag(word: string) {
  return { id: word, label: word, hue: 'gray' as const }
}

// It has more room than a line, so it stands in a section of its own.
export function isFormatted(type: WorkItemField['type']) {
  return type.kind === 'text' && type.format === 'formatted'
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
    case 'tags':
      return 'Bookmark'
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
  function amount(type: WorkItemField['type'], value: string) {
    if (type.kind !== 'number') return value
    switch (type.unit) {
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
      if (isFormatted(type))
        return bytes(value) > maxTextBytes ? t('textTooLong') : undefined
      if (type.kind === 'text') {
        const { format, most = Infinity } = type
        if (value.trim().length > most) return t('textMost', { most })
        return format === 'link' && !isWebAddress(value.trim())
          ? t('itemsLinkInvalid')
          : undefined
      }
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
