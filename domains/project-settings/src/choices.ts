import { useMessages } from '@aster/i18n/project-settings'
import type { Choice, SearchSelectProps } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'
import type { Field } from './api'
import { kindOf } from './fields/kinds'

export const choiceOf = (
  id: string,
  label: string,
  icon?: IconName,
): Choice => ({ kind: 'option', id, label, ...(icon && { icon }) })

export function remainingFields(
  fields: readonly Field[],
  asked: readonly { readonly id: string }[],
) {
  return fields
    .filter((field) => !asked.some(({ id }) => id === field.id))
    .map(({ id, name, kind }) => choiceOf(id, name, kindOf(kind).icon))
}

export function useSelectLabels(): SearchSelectProps['labels'] {
  const t = useMessages()
  return {
    search: t('gridFilterOptions'),
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('gridSearchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count) => t('gridMore', { count }),
    overflowLabel: (count) => t('gridMoreLabel', { count }),
  }
}
