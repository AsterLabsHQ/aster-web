import type { Message } from '@aster/i18n/automation'
import type { Result, StepResult } from './port'

const outcomes: Record<Result['status'], Message> = {
  succeeded: 'autoSucceeded',
  skipped: 'autoSkipped',
  failed: 'autoFailed',
  would_apply: 'autoWouldApply',
}
export const statusText = (result: Pick<Result, 'status'>) =>
  outcomes[result.status]

const reasons = new Map<string, Message>([
  ['trigger_mismatch', 'autoNoMatch'],
  ['conditions_not_met', 'autoNoMatchConditions'],
  ['transition_source_mismatch', 'autoSourceChanged'],
  ['transition_required_field', 'autoRequiredField'],
  ['transition_role_required', 'autoRoleRequired'],
  ['task_predecessors_incomplete_for_finish', 'autoPredecessors'],
  ['record_action_forbidden', 'autoItemForbidden'],
  ['record_frozen', 'autoItemFrozen'],
  ['invalid_schedule_range', 'autoInvalidDates'],
  ['application_operation_forbidden', 'autoAuthority'],
  ['invalid_assignee', 'autoInvalidAssignee'],
  ['work_item_recovered_since_event', 'autoRecovered'],
  ['work_item_type_disabled', 'autoDisabledType'],
  ['record_not_found', 'autoMissingItem'],
  ['invalid_automation_definition', 'autoInvalid'],
  ['automation_authority_unavailable', 'autoAuthority'],
  ['automation_assignment_forbidden', 'autoAssignRight'],
  ['automation_no_eligible_assignees', 'autoNoAssignees'],
  ['automation_already_assigned', 'autoAssigned'],
  ['automation_assignees_unchanged', 'autoSamePeople'],
  ['automation_notification_no_recipients', 'autoNoRecipients'],
  ['automation_notification_source_node_mismatch', 'autoNodeChanged'],
  ['automation_notification_channel_unavailable', 'autoChannelGone'],
  ['automation_rule_paused', 'autoPaused'],
  ['automation_rule_deleted', 'autoRemoved'],
  ['automation_schedule_finished', 'autoScheduleOver'],
  ['metric_digest_recipients_unavailable', 'autoNoRecipients'],
  ['metric_digest_recipient_unavailable', 'autoRecipientLost'],
  ['recurrence_stopped', 'autoRecurrenceOver'],
  ['deadline_not_set', 'autoNoDate'],
  ['dwell_not_applicable', 'autoDwell'],
  ['dwell_elapsed_before_activation', 'autoElapsed'],
  ['member_disabled', 'autoDisabledMember'],
  ['trigger_actor_excluded', 'autoActorExcluded'],
  ['not_project_member', 'autoNotMember'],
  ['work_item_not_readable', 'autoItemHidden'],
  ['node_editor_required', 'autoNodeEditor'],
])

export function reasonText(reason: string): Message {
  return reasons.get(reason) ?? 'autoUnknownReason'
}

export function stepReason(
  step: StepResult,
  result: Partial<Pick<Result, 'status' | 'reasonCode'>>,
): Message | undefined {
  if (step.reasonCode !== undefined && step.reasonCode !== '')
    return reasonText(step.reasonCode)
  if (step.status !== 'skipped') return undefined
  if (result.status === 'failed') return 'autoAtomic'
  return result.reasonCode !== undefined && result.reasonCode !== ''
    ? reasonText(result.reasonCode)
    : undefined
}

type Delivery = NonNullable<StepResult['channelDelivery']>['status']
const deliveries: Record<Delivery, Message> = {
  pending: 'autoQueued',
  leased: 'autoSending',
  retrying: 'autoRetrying',
  delivered: 'autoDelivered',
  failed: 'autoDeliveryFailed',
  canceled: 'autoCanceled',
}

export function deliveryText(status: Delivery) {
  return deliveries[status]
}
