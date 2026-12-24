import * as z from 'zod/mini'
import { createTransport, type Cancellation, type Token } from './index'
import { inbox, read, unreadCount, type Registry } from './operations'

const unread = z.object({ unreadCount })

const registry: Registry = [
  ['countUnreadMemberNotifications', read(inbox + '/unread-count')],
]

export function connectUnread(token: Token) {
  const request = createTransport(registry, token)
  return {
    countUnread: async (signal: Cancellation) => {
      const { value } = await request('countUnreadMemberNotifications', {
        signal,
      })
      return unread.parse(value).unreadCount
    },
  }
}
