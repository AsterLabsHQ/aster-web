import { defer } from '@aster/platform'
import { onlyKeys, type Entry, type Text } from './entry'
import { canEditValues, writeValues } from './field-values'
import type { Context, Step } from './port'
import { typesOf } from './selectors'
import {
  assignmentIssue,
  datesIssue,
  notificationIssue,
  titleIssue,
  channelIssue,
} from './step-validation'

import { moveUnavailable, transitionIssue } from './transitions'

type Kind = Step['kind']
type StepEntry = Entry<Kind, Step>
type Target = (value: Step, context: Context) => string | undefined

function action(
  entry: Omit<StepEntry, 'read' | 'write'>,
  keys: readonly (keyof Step)[],
  target?: Target,
): StepEntry {
  return {
    ...entry,
    read: (step, context) => {
      if (step.kind !== entry.id || !onlyKeys(step, ['kind', ...keys]))
        return undefined
      if (target && !canEditValues(context, target(step, context), step.values))
        return undefined
      if (
        step.notificationTemplate &&
        (!onlyKeys(step.notificationTemplate, [
          'title',
          'paragraphs',
          'fields',
        ]) ||
          step.notificationTemplate.fields?.some(
            (field) => !onlyKeys(field, ['label', 'fieldId']),
          ) === true)
      )
        return undefined
      return step
    },
    write: (step, context) => {
      if (!target || !step.values) return step
      const values = writeValues(context, target(step, context), step.values)
      if (!values) throw Error('AUTOMATION_VALUES_INCOMPLETE')
      return { ...step, values }
    },
  }
}

type Summary = Pick<StepEntry, 'id' | 'icon' | 'label' | 'line'>

const steps: readonly (StepEntry | Summary)[] = [
  action(
    {
      id: 'set_fields',
      label: 'thenFields',
      icon: 'Pencil',
      form: defer(async () => (await import('./steps/fields')).SetFields),
      start: () => ({ kind: 'set_fields', values: {} }),
      problem: (step, context) => {
        const values = writeValues(context, context.trigger.typeId, step.values)
        return values && Object.keys(values).length > 0
          ? undefined
          : 'thenChooseFields'
      },
      line: (t, definition, { values }) => {
        const entries = Object.entries(values ?? {})
        const [fieldId, value] = entries.at(0) ?? []
        const first = definition.fields.find(({ id }) => id === fieldId)
        if (!first || entries.length > 1) return t('lineFields')
        return t(value === null ? 'lineClearField' : 'lineSetField', {
          field: first.name,
        })
      },
    },
    ['values'],
    (_, context) => context.trigger.typeId,
  ),
  action(
    {
      id: 'transition_status',
      label: 'thenMove',
      icon: 'ArrowRight',
      form: defer(async () => (await import('./steps/transition')).Transition),
      start: () => ({ kind: 'transition_status' }),
      unavailable: moveUnavailable,
      problem: transitionIssue,
      line: (t, definition, { workflowId, toStatusId }) => {
        const workflow = definition.workflows.find(
          ({ id }) => id === workflowId,
        )
        const status = workflow?.statuses.find(({ id }) => id === toStatusId)
        return status ? t('lineMoveTo', { status: status.name }) : t('lineMove')
      },
    },
    ['workflowId', 'fromStatusId', 'toStatusId'],
  ),
  action(
    {
      id: 'set_dates',
      label: 'thenDates',
      icon: 'Calendar',
      form: defer(async () => (await import('./steps/dates')).SetDates),
      start: () => ({ kind: 'set_dates' }),
      problem: datesIssue,
      line: (t) => t('lineDates'),
    },
    ['startDate', 'dueDate'],
  ),
  action(
    {
      id: 'set_assignees',
      label: 'thenAssign',
      icon: 'User',
      form: defer(async () => (await import('./steps/assignees')).SetAssignees),
      start: () => ({
        kind: 'set_assignees',
        assignees: { kind: 'members', mode: 'replace' },
      }),
      unavailable: ({ executor }) =>
        executor !== undefined && executor.automationAssign !== true
          ? 'assignGrant'
          : undefined,
      problem: assignmentIssue,
      line: (t, definition, { assignees }) => {
        if (assignees?.kind === 'creator') return t('lineCreator')
        const role = definition.roles.find(({ id }) => id === assignees?.roleId)
        return role ? t('lineAssignRole', { role: role.name }) : t('lineAssign')
      },
    },
    ['assignees'],
  ),
  action(
    {
      id: 'create_record',
      label: 'thenMake',
      icon: 'Plus',
      form: defer(async () => (await import('./steps/create')).CreateItem),
      start: () => ({ kind: 'create_record' }),
      problem: ({ title, typeId, values }, context) => {
        const type = typesOf(context.definition).find(({ id }) => id === typeId)
        if (!type || type.disabled === true) return 'makeChooseType'
        return (
          titleIssue(title) ??
          (writeValues(context, typeId, values)
            ? undefined
            : 'thenChooseFields')
        )
      },
      line: (t, definition, { typeId }) => {
        const type = definition.types.find(({ id }) => id === typeId)
        return type ? t('lineMakeType', { type: type.name }) : t('lineMake')
      },
    },
    ['typeId', 'title', 'values'],
    (step) => step.typeId,
  ),
  action(
    {
      id: 'send_notification',
      label: 'thenNotify',
      icon: 'Inbox',
      maxOne: true,
      form: defer(async () => (await import('./steps/notification')).Notify),
      start: () => ({
        kind: 'send_notification',
        recipients: [],
        notificationTemplate: { title: '' },
      }),
      problem: notificationIssue,
      line: (t) => t('lineNotify'),
    },
    ['recipients', 'notificationTemplate'],
  ),
  action(
    {
      id: 'send_channel_message',
      icon: 'Inbox',
      label: 'thenChannel',
      maxOne: true,
      form: defer(async () => (await import('./steps/channel')).ChannelMessage),
      start: () => ({
        kind: 'send_channel_message',
        notificationTemplate: { title: '' },
      }),
      unavailable: ({ definition }) =>
        definition.channels.length ? undefined : 'thenNone',
      problem: channelIssue,
      line: (t, definition, step) => {
        const channel = definition.channels.find(
          ({ id }) => id === step.channelId,
        )
        return channel
          ? t('lineChannelNamed', { name: channel.name })
          : t('lineChannel')
      },
    },
    ['channelId', 'notificationTemplate'],
  ),
  {
    id: 'send_metric_digest',
    icon: 'ChartColumn',
    label: 'thenDigest',
    line: (t) => t('lineDigest'),
  },
]

export const stepEntries = steps.filter(
  (entry): entry is StepEntry => 'form' in entry,
)
export const stepEntry = (kind: Kind) =>
  stepEntries.find(({ id }) => kind === id)

export function stepLabel(t: Text, kind: Kind) {
  return t(steps.find(({ id }) => id === kind)?.label ?? 'thenOther')
}

export const stepLine: StepEntry['line'] = (t, definition, value) =>
  steps.find(({ id }) => id === value.kind)?.line(t, definition, value) ??
  t('lineOtherStep')
