import type { useMessages } from '@aster/i18n/work-items'
import { diffDays, parseCalendarDate, type CalendarDate } from '@aster/ui'
import type { useDateTexts } from '../dates'
import type { Sprint, SprintRefusal, SprintState } from './api'
import type { ItemGroup } from './groups'

type Translate = ReturnType<typeof useMessages>

export function stateText(t: Translate, state: SprintState) {
  switch (state) {
    case 'active':
      return t('sprintActive')
    case 'planned':
      return t('sprintPlanned')
    case 'completed':
      return t('sprintCompleted')
  }
}

export function stateHue(state: SprintState) {
  switch (state) {
    case 'active':
      return 'blue'
    case 'planned':
      return 'gray'
    case 'completed':
      return 'green'
  }
}

export function groupText(t: Translate, group: ItemGroup) {
  switch (group) {
    case 'open':
      return t('sprintOpen')
    case 'done':
      return t('mineFinished')
    case 'ended':
      return t('sprintEnded')
    case 'removed':
      return t('sprintRemoved')
  }
}

export function sprintRefusalText(t: Translate, refusal: SprintRefusal) {
  switch (refusal) {
    case 'stale':
      return t('sprintStale')
    case 'forbidden':
      return t('sprintForbidden')
    case 'gone':
      return t('sprintGone')
    case 'target':
      return t('sprintTargetGone')
    case 'full':
      return t('sprintFull')
    case 'failed':
      return t('recordFailed')
  }
}

// When a sprint takes place, and how much of that is left.
export function timeFacts(
  t: Translate,
  { startDate, dueDate, state }: Sprint,
  today: CalendarDate,
  { range }: ReturnType<typeof useDateTexts>,
) {
  const start =
    startDate === undefined ? undefined : parseCalendarDate(startDate)
  const end = dueDate === undefined ? undefined : parseCalendarDate(dueDate)
  const days = state === 'active' && end ? diffDays(today, end) : undefined
  return [
    start || end ? range(start, end) : t('sprintUndated'),
    ...(days === undefined
      ? []
      : [
          days < 0
            ? t('sprintLate', { count: -days })
            : t('sprintLeft', { count: days }),
        ]),
  ]
}
