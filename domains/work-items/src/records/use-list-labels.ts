import { useMessages } from '@aster/i18n/work-items'

export function useListLabels() {
  const t = useMessages()
  return {
    title: t('gridTitle'),
    status: t('gridStatus'),
    code: t('gridId'),
    owner: t('gridOwner'),
    schedule: t('gridSchedule'),
    importTitle: t('importTitle'),
    exportTitle: t('exportTitle'),
  }
}
