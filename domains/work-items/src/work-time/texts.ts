import type { useMessages } from '@aster/i18n/work-items'
import type { WorkTimeRefusal } from './api'
import { splitMinutes } from './duration'

type Translate = ReturnType<typeof useMessages>

export function formatDuration(t: Translate, totalMinutes: number): string {
  const { hours, minutes } = splitMinutes(totalMinutes)
  if (hours > 0 && minutes > 0)
    return t('workTimeHoursMinutes', { hours, minutes })
  if (hours > 0 || minutes === 0) return t('workTimeHours', { hours })
  return t('workTimeMinutes', { minutes })
}

export function refusalText(
  t: Translate,
  // `moved`: somebody changed the entry, and it is not in the list that is open.
  refusal: WorkTimeRefusal | 'moved',
): string {
  switch (refusal) {
    case 'moved':
      return t('workTimeMoved')
    case 'disabled':
      return t('workTimeDisabled')
    case 'forbidden':
      return t('workTimeForbidden')
    case 'gone':
      return t('workTimeGone')
    case 'dailyLimit':
      return t('workTimeDailyLimit')
    case 'voided':
      return t('workTimeVoided')
    case 'stale':
      return t('workTimeStale')
    case 'failed':
      return t('recordFailed')
  }
}
