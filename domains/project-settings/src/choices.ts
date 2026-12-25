import { useMessages } from '@aster/i18n/project-settings'
import type { Choice, SearchSelectProps } from '@aster/ui'
import type { IconName } from '@aster/ui/icons'

export const choiceOf = (
  id: string,
  label: string,
  icon?: IconName,
): Choice => ({ kind: 'option', id, label, ...(icon && { icon }) })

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
