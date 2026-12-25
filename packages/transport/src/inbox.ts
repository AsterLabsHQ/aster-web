import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import {
  id,
  inbox,
  moment,
  read,
  recordId,
  send,
  unreadCount,
  type Body,
  type Query,
  type Registry,
  type Schemas,
} from './operations'

type Notification = Schemas['MemberNotification']
type AccessNotification = Schemas['MemberSpaceAccessNotification']
type NotificationContent = Pick<
  Schemas['NotificationContent'],
  'title' | 'paragraphs' | 'fields'
> & { link?: Pick<Schemas['NotificationLink'], 'archived' | 'recycleBin'> }
type NotificationKind = NonNullable<Query<'listMemberNotifications'>['kind']>
type AgentKind = Schemas['MemberAgentNotification']['kind']
// What the kind alone says, and what the server words.
type PlainKind = AgentKind | 'node_consent_revoked'
const anyNotification = z.object({
  id,
  projectId: z.exactOptional(id),
  recordId: z.exactOptional(recordId),
  triggerActor: z.exactOptional(
    z.object({
      kind: z.enum(['member', 'application', 'system']),
      id: z.exactOptional(id),
      name: z.exactOptional(z.string()),
    }),
  ),
  latestAt: moment,
  mergeCount: z.int().check(z.positive()),
  readAt: z.exactOptional(moment),
})
const notification: z.ZodMiniType<
  Pick<Notification, 'id' | 'latestAt' | 'mergeCount' | 'readAt'> & {
    projectId?: string
    recordId?: string
    triggerActor?: Schemas['MemberNotificationActor']
  } & (
      | Pick<AccessNotification, 'kind' | 'spaceId' | 'status'>
      | { kind: PlainKind }
      | {
          kind: Exclude<
            NotificationKind,
            AccessNotification['kind'] | PlainKind
          >
          content: NotificationContent
        }
    )
> = z.discriminatedUnion('kind', [
  z.extend(anyNotification, {
    kind: z.enum(['space_access_review', 'space_access_result']),
    spaceId: id,
    status: z.enum(['pending', 'approved', 'rejected', 'superseded']),
  }),
  z.extend(anyNotification, {
    kind: z.enum([
      'agent_question',
      'agent_completed',
      'agent_failed',
      'node_consent_revoked',
    ]),
  }),
  z.extend(anyNotification, {
    kind: z.enum([
      'automation_work_item',
      'followed_work_item',
      'comment_mention',
      'metric_digest',
      'review_issue',
      'record_import_completed',
      'work_item_assigned',
      'work_item_node_assigned',
      'work_item_due',
    ]),
    content: z.object({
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
    }),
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
