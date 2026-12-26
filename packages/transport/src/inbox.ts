import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  displayKind,
  id,
  inbox,
  moment,
  read,
  recordId,
  send,
  unreadCount,
  type Body,
  type Registry,
  type Schemas,
} from './operations'

type Notification = Schemas['MemberNotification']
type AccessNotification = Schemas['MemberSpaceAccessNotification']
type ProjectAccessNotification = Schemas['MemberProjectAccessNotification']
type NotificationContent = Pick<
  Schemas['NotificationContent'],
  | 'title'
  | 'paragraphs'
  | 'fields'
  | 'workItem'
  | 'statusChange'
  | 'importResult'
> & {
  link?: Pick<Schemas['NotificationLink'], 'archived' | 'recycleBin'>
  node?: Pick<Schemas['NotificationNode'], 'nodeName'>
  due?: Pick<Schemas['NotificationDue'], 'dueDate'> & { phase: string }
}
const rows = z.int().check(z.nonnegative())
const content: z.ZodMiniType<NotificationContent> = z.object({
  title: z.string(),
  paragraphs: z.exactOptional(z.array(z.string())),
  fields: z.exactOptional(
    z.array(z.object({ label: z.string(), value: z.string() })),
  ),
  link: z.exactOptional(
    z.object({
      archived: z.exactOptional(z.literal(true)),
      recycleBin: z.exactOptional(z.literal(true)),
    }),
  ),
  workItem: z.exactOptional(
    z.object({ title: z.string(), displayCode: z.exactOptional(z.string()) }),
  ),
  statusChange: z.exactOptional(
    z.object({
      previousStatus: id,
      previousStatusName: z.exactOptional(z.string()),
      status: id,
      statusName: z.exactOptional(z.string()),
    }),
  ),
  importResult: z.exactOptional(
    z.object({
      fileName: z.exactOptional(z.string()),
      totalRows: rows,
      createdRows: rows,
      failedRows: rows,
      skippedRows: rows,
    }),
  ),
  node: z.exactOptional(z.object({ nodeName: z.exactOptional(z.string()) })),
  due: z.exactOptional(z.object({ phase: displayKind, dueDate: z.iso.date() })),
})
const anyNotification = z.object({
  id,
  triggerActor: z.exactOptional(
    z.object({
      kind: displayKind,
      id: z.exactOptional(id),
      name: z.exactOptional(z.string()),
    }),
  ),
  latestAt: moment,
  mergeCount: z.int().check(z.positive()),
  readAt: z.exactOptional(moment),
})
const inProject = z.extend(anyNotification, { projectId: id, content })
type Special =
  | (Pick<AccessNotification, 'kind' | 'spaceId'> & { status: string })
  | (Pick<ProjectAccessNotification, 'kind' | 'projectId'> & { status: string })
  | { kind: 'node_consent_revoked' }
  | {
      kind: 'record_import_completed'
      status: string
      content: NotificationContent
    }
  | {
      kind: 'followed_work_item'
      eventType: string
      content: NotificationContent
    }
const notification: z.ZodMiniType<
  Pick<Notification, 'id' | 'latestAt' | 'mergeCount' | 'readAt'> & {
    projectId?: string
    recordId?: string
    triggerActor?: Pick<Schemas['MemberNotificationActor'], 'id' | 'name'> & {
      kind: string
    }
  } & (
      | Special
      | {
          kind: Exclude<Notification['kind'], Special['kind']>
          content: NotificationContent
        }
    )
> = z.discriminatedUnion('kind', [
  z.extend(anyNotification, {
    kind: z.enum(['space_access_review', 'space_access_result']),
    spaceId: id,
    status: displayKind,
  }),
  z.extend(anyNotification, {
    kind: z.enum(['project_access_review', 'project_access_result']),
    projectId: id,
    status: displayKind,
  }),
  z.extend(anyNotification, { kind: z.literal('node_consent_revoked') }),
  z.extend(inProject, { kind: z.literal('metric_digest') }),
  // Events and import outcomes only supply words. A new one can use the server's title.
  z.extend(inProject, {
    kind: z.literal('record_import_completed'),
    status: displayKind,
  }),
  z.extend(inProject, {
    kind: z.literal('followed_work_item'),
    eventType: displayKind,
    recordId: z.exactOptional(recordId),
  }),
  z.extend(inProject, {
    kind: z.enum([
      'agent_question',
      'agent_completed',
      'agent_failed',
      'automation_work_item',
      'comment_mention',
      'comment_reply',
      'review_issue',
      'work_item_assigned',
      'work_item_node_assigned',
      'work_item_due',
    ]),
    recordId,
  }),
])
const notifications = z.object({
  items: z.array(notification),
  nextCursor: z.exactOptional(z.string().check(z.minLength(1))),
  unreadCount,
})
const marked = z.object({ markedCount: unreadCount })
// The version that the person saw. A newer one stays unread.
const seenVersion = { mergeCount: z.int().check(z.positive()) }
const seen = z.strictObject(seenVersion)
const seenTogether = z.strictObject({
  items: z
    .array(z.strictObject({ id, ...seenVersion }))
    .check(z.minLength(1), z.maxLength(100)),
})

const registry: Registry = [
  [
    'listMemberNotifications',
    { ...read(inbox), query: ['cursor', 'limit', 'unreadOnly'] },
  ],
  [
    'markMemberNotificationRead',
    send('POST', inbox + '/{notificationId}:read', seen),
  ],
  [
    'markMemberNotificationsRead',
    send('POST', inbox + ':mark-all-read', seenTogether),
  ],
]

export function connectInbox(token: Token) {
  const request = createTransport(registry, token)
  return {
    listNotifications: async (
      { cursor, unreadOnly }: { cursor?: string; unreadOnly: boolean },
      signal?: Cancellation,
    ) => {
      const { value } = await request('listMemberNotifications', {
        query: {
          limit: unreadOnly ? '100' : '30',
          ...(cursor !== undefined && { cursor }),
          ...(unreadOnly && { unreadOnly: 'true' }),
        },
        ...(signal && { signal }),
      })
      return notifications.parse(value)
    },
    markRead: async (
      notificationId: string,
      body: Body<'markMemberNotificationRead'>,
    ) => {
      const { value } = await request('markMemberNotificationRead', {
        params: { notificationId },
        body,
      })
      return notification.parse(value)
    },
    // Resolves to how many of them the server took.
    markAllRead: async (body: Body<'markMemberNotificationsRead'>) => {
      const { value } = await request('markMemberNotificationsRead', { body })
      return marked.parse(value).markedCount
    },
  }
}
