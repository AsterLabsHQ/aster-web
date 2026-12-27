import * as z from 'zod/mini'
import { uuid } from './automation-actions'
import { distinct } from './fields'
import {
  id,
  moment,
  positiveRevision,
  type Body,
  type Schemas,
} from './operations'

export const trial: z.ZodMiniType<Body<'previewAutomationRule'>> = z
  .strictObject({
    eventId: z.exactOptional(id),
    recordId: z.exactOptional(uuid),
    nodeId: z.exactOptional(id),
    expectedRevision: z.exactOptional(positiveRevision),
  })
  .check(
    z.refine(({ eventId, recordId, nodeId }) =>
      recordId === undefined ? nodeId === undefined : eventId === undefined,
    ),
  )

const resolution: z.ZodMiniType<
  Schemas['AutomationNotificationRecipientResolution']
> = z.object({
  kind: z.string(),
  memberIds: z.array(id),
  skipped: z.array(
    z.object({
      memberId: id,
      reasonCode: z.enum([
        'trigger_actor_excluded',
        'member_disabled',
        'not_project_member',
        'work_item_not_readable',
        'node_editor_required',
      ]),
    }),
  ),
})
const delivery: z.ZodMiniType<Schemas['NotificationChannelDeliveryReceipt']> =
  z.strictObject({
    id,
    channelId: uuid,
    channelKind: z.enum(['webhook', 'feishu_bot']),
    status: z.enum([
      'pending',
      'leased',
      'retrying',
      'delivered',
      'failed',
      'canceled',
    ]),
    attemptCount: z.int().check(z.gte(0), z.lte(10)),
    createdAt: moment,
    lastAttemptAt: z.exactOptional(moment),
    nextAttemptAt: z.exactOptional(moment),
    finishedAt: z.exactOptional(moment),
    failureReason: z.exactOptional(z.string()),
    lastStatusCode: z.exactOptional(z.int().check(z.gte(100), z.lte(599))),
  })
const counts = {
  assignedCount: z.int().check(z.nonnegative()),
  excludedCount: z.int().check(z.nonnegative()),
}
const kind = z.enum([
  'set_fields',
  'create_record',
  'transition_status',
  'send_notification',
  'send_channel_message',
  'send_metric_digest',
  'set_dates',
  'set_assignees',
])
const reasonCode = z.exactOptional(z.string())
const match = {
  status: z.enum(['would_apply', 'skipped', 'failed']),
  recipientResolution: z.exactOptional(z.array(resolution)),
  reasonCode,
}
const result = {
  status: z.enum(['succeeded', 'skipped', 'failed']),
  resultRecordId: z.exactOptional(uuid),
  channelDelivery: z.exactOptional(delivery),
  reasonCode,
}
const previewStep: z.ZodMiniType<Schemas['AutomationPreviewStep']> = z.object({
  kind,
  ...match,
  assigneeResult: z.exactOptional(
    z.object({
      ...counts,
      memberIds: z.exactOptional(z.array(id).check(z.refine(distinct))),
    }),
  ),
})
const sample: z.ZodMiniType<Schemas['AutomationCollectionSample']> = z
  .object({
    recordId: uuid,
    title: z.string(),
    actionStatus: z.exactOptional(z.enum(['would_apply', 'skipped'])),
    recipientResolution: z.exactOptional(z.array(resolution)),
    reasonCode: z.exactOptional(
      z.literal('automation_notification_no_recipients'),
    ),
    steps: z.exactOptional(
      z.array(previewStep).check(z.minLength(1), z.maxLength(10)),
    ),
  })
  .check(
    z.refine(
      ({ reasonCode, actionStatus }) =>
        reasonCode === undefined || actionStatus === 'skipped',
    ),
  )

export const collectionPreview: z.ZodMiniType<
  Schemas['AutomationCollectionPreview']
> = z.object({
  nextScheduledFor: z.exactOptional(moment),
  filterDate: z.exactOptional(z.iso.date()),
  truncated: z.boolean(),
  samples: z.array(sample).check(
    z.maxLength(25),
    z.refine((samples) => distinct(samples.map(({ recordId }) => recordId))),
  ),
  actionIssue: z.exactOptional(
    z.strictObject({
      code: z.enum([
        'work_item_type_disabled',
        'automation_notification_channel_unavailable',
      ]),
      message: z.string(),
    }),
  ),
})

const runStep: z.ZodMiniType<Schemas['AutomationRunStep']> = z.object({
  kind,
  ...result,
  // A receipt can disclose counts only.
  assigneeResult: z.exactOptional(
    z.object({
      ...counts,
      memberIds: z.exactOptional(z.never()),
    }),
  ),
})

const source = {
  ruleId: id,
  ruleRevision: positiveRevision,
  eventId: z.exactOptional(id),
  scheduledFor: z.exactOptional(moment),
  occurrenceDate: z.exactOptional(z.iso.date()),
  datePhase: z.exactOptional(z.enum(['early', 'due', 'late'])),
  sourceRecordId: z.exactOptional(uuid),
  sourceNodeId: z.exactOptional(id),
  sourceNodeAttempt: z.exactOptional(z.int().check(z.positive())),
  sourceStatusId: z.exactOptional(id),
  sourceEnteredAt: z.exactOptional(moment),
}

type Source = Pick<Schemas['AutomationRun'], keyof typeof source>
function validSource(source: Source, digest: boolean) {
  const {
    eventId,
    scheduledFor,
    occurrenceDate,
    datePhase,
    sourceRecordId,
    sourceNodeId,
    sourceNodeAttempt,
    sourceStatusId,
    sourceEnteredAt,
  } = source
  if (scheduledFor !== undefined && eventId !== undefined) return false
  if (
    scheduledFor === undefined &&
    (occurrenceDate !== undefined || sourceEnteredAt !== undefined)
  )
    return false
  if ((sourceNodeId !== undefined) !== (sourceNodeAttempt !== undefined))
    return false
  if (sourceEnteredAt === undefined && sourceStatusId !== undefined)
    return false
  if (
    sourceEnteredAt !== undefined &&
    (sourceNodeId === undefined) === (sourceStatusId === undefined)
  )
    return false
  return digest
    ? eventId === undefined &&
        sourceRecordId === undefined &&
        sourceNodeId === undefined &&
        sourceEnteredAt === undefined &&
        datePhase === undefined
    : (occurrenceDate !== undefined) === (datePhase !== undefined)
}

function validPreview(preview: Schemas['AutomationPreview']) {
  const {
    actionKind,
    recipientResolution,
    sourceNodeId,
    scheduledFor,
    eventId,
    steps,
  } = preview
  const digest = actionKind === 'send_metric_digest'
  if (!validSource(preview, digest) || (digest && recipientResolution))
    return false
  if (sourceNodeId === undefined || scheduledFor !== undefined) return true
  return (
    eventId !== undefined &&
    (actionKind === 'send_notification' ||
      actionKind === 'send_channel_message' ||
      steps?.some(({ kind }) => kind === 'send_notification') === true)
  )
}
export const preview: z.ZodMiniType<Schemas['AutomationPreview']> = z
  .object({
    ...source,
    actionKind: kind,
    ...match,
    steps: z.exactOptional(z.array(previewStep)),
  })
  .check(z.refine(validPreview))

function validRun(run: Schemas['AutomationRun']) {
  const {
    originKind,
    eventId,
    scheduledFor,
    collectionBatchId,
    sourceNodeId,
    sourceRecordId,
    resultRecordId,
    occurrenceDate,
  } = run
  const digest = originKind === 'metric_digest'
  if (!validSource(run, digest)) return false
  if (
    scheduledFor === undefined &&
    (eventId === undefined ||
      sourceNodeId !== undefined ||
      collectionBatchId !== undefined)
  )
    return false
  return digest
    ? occurrenceDate !== undefined &&
        resultRecordId === undefined &&
        collectionBatchId === undefined
    : sourceRecordId !== undefined
}
export const run: z.ZodMiniType<Schemas['AutomationRun']> = z
  .object({
    ...source,
    id,
    originKind: z.enum(['work_item', 'metric_digest']),
    collectionBatchId: z.exactOptional(id),
    ...result,
    processedAt: moment,
    steps: z.exactOptional(z.array(runStep)),
  })
  .check(z.refine(validRun))
