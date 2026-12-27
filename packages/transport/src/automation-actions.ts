import * as z from 'zod/mini'
import { ids } from './automation-triggers'
import { changedValues, distinct } from './fields'
import { id, recordId, type Schemas } from './operations'

type Assignment = Schemas['AutomationAssignees']
type Assignees = Pick<Assignment, 'kind' | 'mode' | 'roleId' | 'memberIds'> &
  Partial<Pick<Assignment, 'onlyIfUnassigned'>>
const assignees: z.ZodMiniType<Assignees> = z
  .strictObject({
    kind: z.enum(['members', 'creator', 'role']),
    mode: z.enum(['replace', 'add']),
    memberIds: z.exactOptional(ids.check(z.maxLength(10))),
    roleId: z.exactOptional(id),
    onlyIfUnassigned: z.exactOptional(z.boolean()),
  })
  .check(
    z.refine(
      ({ kind, memberIds, roleId }) =>
        (kind === 'members') === (memberIds !== undefined) &&
        (kind === 'role') === (roleId !== undefined),
    ),
  )

type Selector = Schemas['AutomationNotificationRecipient']
type Recipient = Omit<Selector, 'addedOnly'> &
  Partial<Pick<Selector, 'addedOnly'>>
const recipient: z.ZodMiniType<Recipient> = z
  .strictObject({
    kind: z.enum([
      'members',
      'roles',
      'record_assignees',
      'trigger_node_assignees',
      'active_node_assignees',
      'followers',
      'creator',
      'trigger_actor',
    ]),
    memberIds: z.exactOptional(ids),
    roleIds: z.exactOptional(ids),
    addedOnly: z.exactOptional(z.boolean()),
  })
  .check(
    z.refine(
      ({ kind, memberIds, roleIds, addedOnly }) =>
        (kind === 'members') === (memberIds !== undefined) &&
        (kind === 'roles') === (roleIds !== undefined) &&
        (kind === 'record_assignees' || addedOnly !== true),
    ),
  )

const recipients = z.array(recipient).check(
  z.minLength(1),
  z.maxLength(8),
  z.refine((items) => distinct(items.map(({ kind }) => kind))),
)
const nonempty = z.string().check(z.minLength(1))
const notificationTemplate: z.ZodMiniType<Schemas['NotificationTemplate']> =
  z.strictObject({
    title: nonempty,
    paragraphs: z.exactOptional(z.array(z.string()).check(z.maxLength(20))),
    fields: z.exactOptional(
      z
        .array(z.strictObject({ label: nonempty, fieldId: id }))
        .check(z.maxLength(20)),
    ),
  })

export const uuid = recordId.check(z.lowercase())
const chart: z.ZodMiniType<Schemas['MetricDigestChartRef']> =
  z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('panorama_view'),
      chartId: uuid,
      viewId: id,
    }),
    z.strictObject({
      kind: z.literal('project_view'),
      chartId: uuid,
      projectId: id,
      viewId: id,
    }),
    z.strictObject({
      kind: z.literal('metric_board'),
      chartId: uuid,
      boardId: uuid,
    }),
  ])
const digest = z
  .strictObject({
    kind: z.literal('send_metric_digest'),
    charts: z.array(chart).check(
      z.minLength(1),
      z.maxLength(10),
      z.refine((items) => distinct(items.map(({ chartId }) => chartId))),
    ),
    memberIds: z.exactOptional(ids),
    channelId: z.exactOptional(uuid),
  })
  .check(
    z.refine(
      ({ memberIds, channelId }) =>
        (memberIds === undefined) !== (channelId === undefined),
    ),
  )

const values = changedValues.check(
  z.refine((entries) => Object.keys(entries).length <= 80),
)
const date = z.exactOptional(
  z.union([
    z.literal(''),
    z.iso.date(),
    z.string().check(z.regex(/^today([+-][1-9][0-9]{0,2})?$/)),
  ]),
)
type Action = Omit<Schemas['AutomationAction'], 'assignees' | 'recipients'> & {
  assignees?: Assignees
  recipients?: Recipient[]
}
export const action: z.ZodMiniType<Action> = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('set_fields'),
    values: values.check(
      z.refine((entries) => Object.keys(entries).length > 0),
    ),
  }),
  z.strictObject({
    kind: z.literal('create_record'),
    typeId: id,
    title: nonempty.check(z.refine((text) => Array.from(text).length <= 200)),
    values: z.exactOptional(values),
  }),
  z
    .strictObject({
      kind: z.literal('transition_status'),
      workflowId: z.exactOptional(id),
      fromStatusId: id,
      toStatusId: id,
    })
    .check(
      z.refine(({ fromStatusId, toStatusId }) => fromStatusId !== toStatusId),
    ),
  z
    .strictObject({
      kind: z.literal('set_dates'),
      startDate: date,
      dueDate: date,
    })
    .check(
      z.refine(
        ({ startDate, dueDate }) =>
          startDate !== undefined || dueDate !== undefined,
      ),
    ),
  z.strictObject({ kind: z.literal('set_assignees'), assignees }),
  z.strictObject({
    kind: z.literal('send_notification'),
    recipients,
    notificationTemplate,
  }),
  z.strictObject({
    kind: z.literal('send_channel_message'),
    channelId: uuid,
    notificationTemplate,
  }),
  digest,
])

export const actions = z.array(action).check(
  z.minLength(1),
  z.maxLength(10),
  z.refine((steps) =>
    distinct(
      steps
        .map(({ kind }) => kind)
        .filter(
          (kind) =>
            kind === 'send_notification' || kind === 'send_channel_message',
        ),
    ),
  ),
)
