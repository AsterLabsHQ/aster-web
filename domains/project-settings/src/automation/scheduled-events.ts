import { currentDay } from '@aster/i18n'
import type { Message } from '@aster/i18n/automation-events'
import { formatCalendarDate } from '@aster/ui'
import { onlyKeys, type Entry } from './entry'
import type { Context, Trigger } from './port'
import { canEditConditions, writeConditions } from './predicates'
import { deadlineLine, dwellLine, scheduleLine } from './schedule-lines'
import { dateFields, dwellStatuses } from './schedule-options'
import {
  inRange,
  knownFilter,
  validClock,
  validFilter,
  validNodeSelection,
  validSchedule,
} from './schedule-validation'
import { typesOf } from './selectors'

type Event = Omit<Entry<Trigger['eventType'], Trigger>, 'form'>

// A new plan starts today, in the time zone of the person who makes it.
const startClock = () => ({
  localTime: '09:00',
  timeZone: new Intl.DateTimeFormat().resolvedOptions().timeZone,
})
const startCalendar = () => ({
  ...startClock(),
  frequency: 'day' as const,
  every: 1,
  startDate: formatCalendarDate(currentDay()),
})
const calendarKeys = [
  'localTime',
  'timeZone',
  'frequency',
  'every',
  'weekday',
  'monthDay',
  'startDate',
  'endDate',
] as const
const itemKeys = ['eventType', 'typeId'] as const
const nodeKeys = ['workflowId', 'nodeId', 'nodeIds'] as const

function item({ trigger: { typeId } }: Context) {
  return typeId === undefined ? {} : { typeId }
}

function typeIssue(
  { typeId }: Trigger,
  { definition }: Context,
): Message | undefined {
  return typesOf(definition).some(({ id }) => id === typeId)
    ? undefined
    : 'whenChooseType'
}

function readDeadline(value: Trigger, context: Context) {
  const { deadline } = value
  if (
    !deadline ||
    value.eventType !== 'work_item.date_reached' ||
    !onlyKeys(deadline, [
      'source',
      'offsetDays',
      'localTime',
      'timeZone',
      'recurrence',
    ])
  )
    return undefined
  const { recurrence, source } = deadline
  if (
    recurrence &&
    (!onlyKeys(recurrence, ['everyDays', 'stopWhen']) ||
      (recurrence.stopWhen && !canEditConditions(context, recurrence.stopWhen)))
  )
    return undefined
  const keys = [...itemKeys, 'deadline'] as const
  if (source === 'date_field')
    return onlyKeys(value, [...keys, 'fieldId']) ? value : undefined
  if (source === 'planned_due_date')
    return onlyKeys(value, keys) ? value : undefined
  return onlyKeys(value, [...keys, ...nodeKeys]) ? value : undefined
}

function validDeadline(value: Trigger, context: Context) {
  const { deadline } = value
  if (
    !deadline ||
    !validClock(deadline) ||
    !inRange(deadline.offsetDays ?? 0, -365, 365)
  )
    return false
  const { source, recurrence } = deadline
  if (recurrence) {
    const { everyDays, stopWhen } = recurrence
    if (
      !inRange(everyDays, 1, 365) ||
      (stopWhen && (!stopWhen.length || !writeConditions(context, stopWhen)))
    )
      return false
  }
  if (source === 'planned_due_date') return true
  if (source === 'date_field')
    return dateFields({ definition: context.definition, trigger: value }).some(
      ({ id }) => id === value.fieldId,
    )
  return validNodeSelection(value, context)
}

export const deadlineEvent: Event = {
  id: 'work_item.date_reached',
  label: 'whenDeadline',
  icon: 'Calendar',
  start: (context) => ({
    ...item(context),
    eventType: 'work_item.date_reached',
    deadline: { source: 'planned_due_date', ...startClock() },
  }),
  read: readDeadline,
  write: (value, context) => {
    const { deadline } = value
    const recurrence = deadline?.recurrence
    if (!deadline || !recurrence?.stopWhen) return value
    const stopWhen = writeConditions(context, recurrence.stopWhen)
    if (!stopWhen) throw new Error('AUTOMATION_STOP_CONDITIONS')
    return {
      ...value,
      deadline: { ...deadline, recurrence: { ...recurrence, stopWhen } },
    }
  },
  problem: (value, context) =>
    typeIssue(value, context) ??
    (validDeadline(value, context) ? undefined : 'whenReview'),
  line: deadlineLine,
}

export const dwellEvent: Event = {
  id: 'work_item.dwell_elapsed',
  label: 'whenDwell',
  icon: 'Clock',
  start: (context) => ({
    ...item(context),
    eventType: 'work_item.dwell_elapsed',
    dwell: { source: 'status', durationMinutes: 60 },
  }),
  read: (value) => {
    const { dwell } = value
    if (
      !dwell ||
      value.eventType !== 'work_item.dwell_elapsed' ||
      !onlyKeys(dwell, ['source', 'durationMinutes'])
    )
      return undefined
    const keys = [...itemKeys, 'dwell'] as const
    const known =
      dwell.source === 'status'
        ? onlyKeys(value, [...keys, 'workflowId', 'statusId'])
        : onlyKeys(value, [...keys, ...nodeKeys])
    return known ? value : undefined
  },
  write: (value) => value,
  problem: (value, context) => {
    const problem = typeIssue(value, context)
    if (problem) return problem
    const { dwell } = value
    if (!dwell || !inRange(dwell.durationMinutes, 1, 525600))
      return 'planMinutesRange'
    if (dwell.source === 'node')
      return validNodeSelection(value, context) ? undefined : 'whenReview'
    return dwellStatuses(context.definition, value).some(
      ({ id }) => id === value.statusId,
    )
      ? undefined
      : 'planChooseStatus'
  },
  line: dwellLine,
}

export const collectionEvent: Event = {
  id: 'automation.collection_scheduled',
  label: 'whenCollection',
  icon: 'List',
  start: (context) => ({
    ...item(context),
    eventType: 'automation.collection_scheduled',
    collection: startCalendar(),
  }),
  read: (value) =>
    value.eventType === 'automation.collection_scheduled' &&
    onlyKeys(value, [...itemKeys, 'collection']) &&
    value.collection &&
    onlyKeys(value.collection, [...calendarKeys, 'filters']) &&
    (value.collection.filters ?? []).every(knownFilter)
      ? value
      : undefined,
  write: (value) => value,
  problem: (value, context) => {
    const problem = typeIssue(value, context)
    if (problem) return problem
    const { collection } = value
    if (!collection || !validSchedule(collection)) return 'whenReview'
    const filters = collection.filters ?? []
    if (
      filters.length > 20 ||
      !filters.every((filter) =>
        validFilter({ ...context, trigger: value }, filter),
      )
    )
      return 'planReviewFilters'
    return undefined
  },
  line: (t, definition, { collection, typeId }) =>
    collection
      ? t('planMatching', {
          plan: scheduleLine(t, collection),
          type:
            definition.types.find(({ id }) => id === typeId)?.name ??
            t('whenItem'),
        })
      : t('lineCollection'),
}

export const recurringEvent: Event = {
  id: 'automation.recurring_scheduled',
  label: 'whenRecurring',
  icon: 'RefreshCw',
  start: () => ({
    eventType: 'automation.recurring_scheduled',
    schedule: startCalendar(),
  }),
  read: (value) =>
    value.eventType === 'automation.recurring_scheduled' &&
    onlyKeys(value, ['eventType', 'schedule']) &&
    value.schedule &&
    onlyKeys(value.schedule, calendarKeys)
      ? value
      : undefined,
  write: (value) => value,
  problem: ({ schedule }) =>
    schedule && validSchedule(schedule) ? undefined : 'whenReview',
  line: (t, _definition, { schedule }) =>
    schedule ? scheduleLine(t, schedule) : t('lineRecurring'),
}
