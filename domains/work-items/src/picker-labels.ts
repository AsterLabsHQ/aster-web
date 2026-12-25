import { useMessages } from '@aster/i18n/work-items'

export function usePickerLabels() {
  const t = useMessages()
  const labels = {
    search: t('gridFilterOptions'),
    empty: t('gridNoMatches'),
    searching: t('gridSearching'),
    failed: t('gridSearchFailed'),
    clear: t('gridClearSelection'),
    overflowText: (count: number) => t('gridMore', { count }),
    overflowLabel: (count: number) => t('gridMoreLabel', { count }),
  }
  const directory = {
    ...labels,
    search: t('gridFilterPeople'),
    overflowLabel: (count: number) => t('avatarOverflow', { count }),
  }
  return { labels, directory }
}
