import type { Message } from '@aster/i18n/automation'
import { fieldsOf as boundFields } from '../bindings'
import { dateProblem } from '../defaults/values'
import type { Context, Recipient, Step, Trigger } from './port'
import { nodesOf, rolesOf, validMembers } from './selectors'

export function dateIssue(value: string | undefined): Message | undefined {
  if (value === undefined || value === '') return undefined
  if (value.startsWith('today'))
    return /^today(?:[+-][1-9][0-9]{0,2})?$/.test(value)
      ? undefined
      : 'daysLimit'
  return dateProblem(value) === undefined ? undefined : 'dateInvalid'
}

export function datesIssue({ startDate, dueDate }: Step): Message | undefined {
  if (startDate === undefined && dueDate === undefined) return 'datesChoose'
  const issue = dateIssue(startDate) ?? dateIssue(dueDate)
  if (
    issue !== undefined ||
    startDate === undefined ||
    dueDate === undefined ||
    startDate === '' ||
    dueDate === ''
  )
    return issue
  // Mixed absolute and relative dates can be compared only at run time.
  if (startDate.startsWith('today') !== dueDate.startsWith('today'))
    return undefined
  const reversed = startDate.startsWith('today')
    ? Number(startDate.slice(5)) > Number(dueDate.slice(5))
    : startDate > dueDate
  return reversed ? 'dateOrder' : undefined
}

export function titleIssue(title: string | undefined): Message | undefined {
  return title !== undefined &&
    title.trim() !== '' &&
    Array.from(title).length <= 200
    ? undefined
    : 'makeTitleRequired'
}

function validRoles(
  { definition, trigger }: Context,
  ids: readonly string[] = [],
) {
  const roles = rolesOf(definition, trigger.typeId)
  return (
    ids.length > 0 &&
    ids.length <= 50 &&
    new Set(ids).size === ids.length &&
    ids.every((id) => roles.some((role) => role.id === id))
  )
}

export function assignmentIssue(
  { assignees }: Step,
  context: Context,
): Message | undefined {
  if (context.executor?.automationAssign !== true) return 'assignGrant'
  if (!assignees) return 'assignChoose'
  if (
    assignees.kind === 'members' &&
    !validMembers(context, assignees.memberIds, true)
  )
    return 'assignPeople'
  if (
    assignees.kind === 'role' &&
    !validRoles(context, [assignees.roleId ?? ''])
  )
    return 'assignRoleChoose'
  return undefined
}

export const canNotifyAdded = (trigger: Trigger) =>
  trigger.eventType === 'work_item.assignees_changed'

export function canNotify(
  kind: Recipient['kind'],
  { trigger, definition }: Context,
) {
  if (kind === 'trigger_actor')
    return (
      trigger.eventType !== 'work_item.created' &&
      !trigger.deadline &&
      !trigger.dwell &&
      !trigger.collection &&
      !trigger.schedule
    )
  if (kind !== 'trigger_node_assignees') return true
  if (trigger.workflowId === undefined || trigger.workflowId === '')
    return false
  const { nodeId, nodeIds } = trigger
  const selected = nodeId !== undefined && nodeId !== '' ? [nodeId] : nodeIds
  const available = nodesOf(definition, trigger).filter(
    (node) => node.completion !== 'automatic' && node.restricted !== true,
  )
  if (selected === undefined || selected.length === 0)
    return (
      trigger.eventType === 'work_item.node_activated' && available.length > 0
    )
  return (
    (trigger.eventType === 'work_item.node_activated' ||
      trigger.eventType === 'work_item.node_completed' ||
      trigger.dwell?.source === 'node' ||
      trigger.deadline?.source.startsWith('node_') === true) &&
    selected.every((id) => available.some((node) => node.id === id))
  )
}

export function channelIssue(
  { channelId, notificationTemplate }: Step,
  context: Context,
): Message | undefined {
  if (channelId === undefined || channelId === '') return 'thenChooseChannel'
  if (!context.definition.channels.some(({ id }) => id === channelId))
    return 'autoChannelGone'
  return messageIssue(notificationTemplate, context)
}

export function noticeFields({ definition, trigger }: Context) {
  const type = definition.types.find(({ id }) => id === trigger.typeId)
  return type ? boundFields(definition, type) : []
}

export function messageIssue(
  message: Step['notificationTemplate'],
  context: Context,
): Message | undefined {
  if (!message || message.title.trim() === '') return 'notifyChooseTitle'
  const { title, fields = [], paragraphs = [] } = message
  if (paragraphs.some((part) => !part.trim()) || paragraphs.length > 20)
    return 'notifyParagraphLimit'
  const available = noticeFields(context)
  if (
    fields.some(
      ({ fieldId, label }) =>
        !label.trim() || !available.some(({ id }) => fieldId === id),
    )
  )
    return 'notifyCheckField'
  const content = [title, ...paragraphs]
  const count = content.reduce(
    (sum, part) => sum + part.split('{{').length - 1,
    fields.length,
  )
  const text = [
    ...content,
    ...fields.flatMap(({ fieldId, label }) => [fieldId, label]),
  ]
  if (
    count > 20 ||
    text.reduce((sum, part) => sum + Array.from(part.trim()).length, 0) > 500
  )
    return 'notifyLimit'
  return undefined
}

export function notificationIssue(
  { recipients = [], notificationTemplate }: Step,
  context: Context,
): Message | undefined {
  if (
    !recipients.length ||
    new Set(recipients.map(({ kind }) => kind)).size !== recipients.length
  )
    return 'notifyChoose'
  for (const recipient of recipients) {
    if (
      !canNotify(recipient.kind, context) ||
      (recipient.addedOnly === true && !canNotifyAdded(context.trigger))
    )
      return 'notifyTrigger'
    if (
      recipient.kind === 'members' &&
      !validMembers(context, recipient.memberIds)
    )
      return 'notifyMembers'
    if (recipient.kind === 'roles' && !validRoles(context, recipient.roleIds))
      return 'notifyRoles'
  }
  return messageIssue(notificationTemplate, context)
}
