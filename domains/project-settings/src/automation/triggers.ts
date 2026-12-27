import { defer } from '@aster/platform'
import { onlyKeys, type Entry, type Text } from './entry'
import type { AutomationDefinition, Trigger } from './port'
import {
  collectionEvent,
  deadlineEvent,
  dwellEvent,
  recurringEvent,
} from './scheduled-events'
import {
  fieldsOf,
  nodesOf,
  statusesOf,
  typesOf,
  workflowsOf,
} from './selectors'

type Event = Trigger['eventType']
type TriggerEntry = Entry<Event, Trigger>
type Line = TriggerEntry['line']

function typeName(t: Text, definition: AutomationDefinition, trigger: Trigger) {
  return (
    definition.types.find(({ id }) => id === trigger.typeId)?.name ??
    t('whenItem')
  )
}

function event(
  entry: Pick<TriggerEntry, 'id' | 'label' | 'icon' | 'form' | 'line'>,
  keys: readonly (keyof Trigger)[] = [],
  valid: (trigger: Trigger, definition: AutomationDefinition) => boolean = () =>
    true,
): TriggerEntry {
  return {
    ...entry,
    start: ({ trigger }) => ({
      eventType: entry.id,
      ...(trigger.typeId !== undefined && { typeId: trigger.typeId }),
    }),
    read: (value) =>
      value.eventType === entry.id &&
      onlyKeys(value, ['eventType', 'typeId', ...keys])
        ? value
        : undefined,
    write: (value) => value,
    problem: (value, { definition }) => {
      if (!typesOf(definition).some(({ id }) => id === value.typeId))
        return 'whenChooseType'
      return valid(value, definition) ? undefined : 'whenReview'
    },
  }
}

const nodeKeys = ['workflowId', 'nodeId'] as const
function nodeExists(trigger: Trigger, definition: AutomationDefinition) {
  return (
    (trigger.workflowId === undefined ||
      workflowsOf(definition, trigger.typeId).some(
        ({ id, nodeFlow }) =>
          id === trigger.workflowId && nodeFlow !== undefined,
      )) &&
    (trigger.nodeId === undefined ||
      nodesOf(definition, trigger).some(({ id }) => id === trigger.nodeId))
  )
}

function nodeName(t: Text, definition: AutomationDefinition, trigger: Trigger) {
  return (
    nodesOf(definition, trigger).find(({ id }) => id === trigger.nodeId)
      ?.name ?? t('whenNode')
  )
}

export const triggerEntries: readonly TriggerEntry[] = [
  event(
    {
      id: 'work_item.created',
      label: 'whenCreated',
      icon: 'Plus',
      form: defer(async () => (await import('./triggers/created')).Created),
      line: (t, definition, trigger) =>
        t(trigger.includeImported === true ? 'lineImported' : 'lineCreated', {
          type: typeName(t, definition, trigger),
        }),
    },
    ['includeImported'],
  ),
  event(
    {
      id: 'work_item.updated',
      label: 'whenUpdated',
      icon: 'Pencil',
      form: defer(async () => (await import('./triggers/updated')).Updated),
      line: (t, definition, trigger) => {
        const type = typeName(t, definition, trigger)
        const field = definition.fields.find(({ id }) => id === trigger.fieldId)
        return field
          ? t('lineField', { type, field: field.name })
          : t('lineUpdated', { type })
      },
    },
    ['fieldId'],
    (value, definition) =>
      value.fieldId === undefined ||
      fieldsOf(definition, value.typeId).some(({ id }) => id === value.fieldId),
  ),
  event(
    {
      id: 'work_item.status_changed',
      label: 'whenStatus',
      icon: 'ArrowRight',
      form: defer(
        async () => (await import('./triggers/status')).StatusChanged,
      ),
      line: (t, definition, trigger) => {
        const type = typeName(t, definition, trigger)
        const status = statusesOf(definition, trigger.typeId).find(
          ({ id }) => id === trigger.statusId,
        )
        return status
          ? t('lineStatusTo', { type, status: status.name })
          : t('lineStatus', { type })
      },
    },
    ['statusId'],
    (value, definition) =>
      value.statusId === undefined ||
      statusesOf(definition, value.typeId).some(
        ({ id }) => id === value.statusId,
      ),
  ),
  event({
    id: 'work_item.assignees_changed',
    label: 'whenAssignees',
    icon: 'User',
    form: defer(
      async () => (await import('./triggers/assignees')).AssigneesChanged,
    ),
    line: (t, definition, trigger) =>
      t('lineAssignees', { type: typeName(t, definition, trigger) }),
  }),
  event(
    {
      id: 'work_item.node_activated',
      label: 'whenActivated',
      icon: 'GitBranch',
      form: defer(async () => (await import('./triggers/activated')).Activated),
      line: (t, definition, trigger) =>
        t('lineActivated', {
          type: typeName(t, definition, trigger),
          node: nodeName(t, definition, trigger),
        }),
    },
    nodeKeys,
    nodeExists,
  ),
  event(
    {
      id: 'work_item.node_completed',
      label: 'whenCompleted',
      icon: 'CircleCheck',
      form: defer(async () => (await import('./triggers/completed')).Completed),
      line: (t, definition, trigger) =>
        t('lineCompleted', {
          type: typeName(t, definition, trigger),
          node: nodeName(t, definition, trigger),
        }),
    },
    nodeKeys,
    nodeExists,
  ),
  {
    ...deadlineEvent,
    form: defer(async () => (await import('./triggers/deadline')).DateReached),
  },
  {
    ...dwellEvent,
    form: defer(async () => (await import('./triggers/dwell')).DwellElapsed),
  },
  {
    ...collectionEvent,
    form: defer(
      async () => (await import('./triggers/collection')).CollectionScheduled,
    ),
  },
  {
    ...recurringEvent,
    form: defer(
      async () => (await import('./triggers/recurring')).RecurringScheduled,
    ),
  },
]

export const triggerEntry = (eventType: Event) =>
  triggerEntries.find(({ id }) => eventType === id)

export const triggerLine: Line = (t, definition, value) =>
  triggerEntry(value.eventType)?.line(t, definition, value) ??
  t('lineOtherEvent')
