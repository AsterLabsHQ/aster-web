import type { Text } from './entry'
import type { AutomationDefinition, Trigger } from './port'
import type { Schedule } from './schedule'
import {
  dateFields,
  dwellStatuses,
  nodesIn,
  selectedNodes,
} from './schedule-options'

export const weekdays = [
  'planMonday',
  'planTuesday',
  'planWednesday',
  'planThursday',
  'planFriday',
  'planSaturday',
  'planSunday',
] as const

function period(
  t: Text,
  { frequency, every: count, monthDay, weekday }: Schedule,
) {
  switch (frequency) {
    case 'day':
      return t('planEachDay', { count })
    case 'week': {
      const key = weekday === undefined ? undefined : weekdays.at(weekday - 1)
      const day = key ? t(key) : t('partUnavailable')
      return t('planEachWeek', { count, day })
    }
    case 'month':
      if (monthDay === undefined) return t('partUnavailable')
      return monthDay === -1
        ? t('planEachLast', { count })
        : t('planEachMonth', { count, day: monthDay })
  }
}

export function scheduleLine(t: Text, value: Schedule) {
  return t('planAt', {
    plan: period(t, value),
    time: value.localTime,
    zone: value.timeZone,
  })
}

function nodeName(t: Text, definition: AutomationDefinition, trigger: Trigger) {
  const ids = selectedNodes(trigger)
  if (!ids.length) return t('whenEveryNode')
  const nodes = nodesIn({ definition, trigger }, trigger.workflowId)
  return ids
    .map(
      (id) =>
        nodes.find((node) => node.id === id)?.name ?? t('partUnavailable'),
    )
    .join(t('planSeparator'))
}

export function dwellLine(
  t: Text,
  definition: AutomationDefinition,
  trigger: Trigger,
) {
  const { dwell, statusId } = trigger
  if (!dwell) return t('lineDwell')
  const target =
    dwell.source === 'status'
      ? (dwellStatuses(definition, trigger).find(({ id }) => id === statusId)
          ?.name ?? t('partUnavailable'))
      : nodeName(t, definition, trigger)
  return t('planAfterMinutes', { count: dwell.durationMinutes, target })
}

function dateSource(
  t: Text,
  definition: AutomationDefinition,
  trigger: Trigger,
) {
  switch (trigger.deadline?.source) {
    case 'planned_due_date':
      return t('planDue')
    case 'date_field':
      return (
        dateFields({ definition, trigger }).find(
          ({ id }) => id === trigger.fieldId,
        )?.name ?? t('partUnavailable')
      )
    case 'node_planned_due':
      return t('planDueFor', { node: nodeName(t, definition, trigger) })
    case 'node_planned_start':
      return t('planStartFor', { node: nodeName(t, definition, trigger) })
    case undefined:
      return t('partUnavailable')
  }
}

export function deadlineLine(
  t: Text,
  definition: AutomationDefinition,
  trigger: Trigger,
) {
  const { deadline } = trigger
  if (!deadline) return t('lineDeadline')
  const date = dateSource(t, definition, trigger)
  const days = deadline.offsetDays ?? 0
  const first =
    days === 0
      ? t('planOn', { date })
      : days < 0
        ? t('planBefore', { date, count: -days })
        : t('planAfter', { date, count: days })
  const plan = deadline.recurrence
    ? t('planRepeatAfter', { first, count: deadline.recurrence.everyDays })
    : first
  return t('planAt', {
    plan,
    time: deadline.localTime,
    zone: deadline.timeZone,
  })
}
