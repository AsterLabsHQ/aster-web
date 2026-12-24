import type { InboxApi, UnreadApi } from '@aster/inbox'
import { HttpError } from '@aster/transport'
import { connectInbox } from '@aster/transport/inbox'
import type { Server } from './guard'

export function openInbox(
  { token, guard }: Server,
  { countUnread }: UnreadApi,
): InboxApi {
  const api = connectInbox(token)
  return {
    countUnread,
    list: (question, signal) => guard(api.listNotifications(question, signal)),
    read: async ({ id, mergeCount }) => {
      try {
        const { readAt } = await guard(api.markRead(id, { mergeCount }))
        return readAt === undefined ? 'newer' : 'read'
      } catch (error) {
        // A message that is gone needs nobody to read it.
        return error instanceof HttpError && error.status === 404
          ? 'read'
          : 'failed'
      }
    },
    listUnread: async (cursor) => {
      try {
        return await guard(
          api.listNotifications({
            unreadOnly: true,
            ...(cursor !== undefined && { cursor }),
          }),
        )
      } catch {
        return undefined
      }
    },
    readMany: async (seen) => {
      try {
        await guard(api.markAllRead({ items: [...seen] }))
        return true
      } catch {
        return false
      }
    },
  }
}
