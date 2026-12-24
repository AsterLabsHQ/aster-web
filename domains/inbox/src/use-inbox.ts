import {
  useAnswer,
  useKept,
  usePages,
  useQueue,
  type Reading,
} from '@aster/platform'
import { useEffect, useEffectEvent, useState } from 'react'
import type { InboxApi, Notification, NotificationPage } from './api'

const pages = 'inbox'
function unreadReading(api: InboxApi): Reading<number> {
  return {
    kind: 'metadata',
    name: [pages, 'unread'],
    staleTime: 30_000,
    every: 60_000,
    read: api.countUnread,
  }
}
const same = (count: number) => count

// How many messages wait. `undefined`: nobody knows yet.
export function useUnread(api: InboxApi) {
  const answer = useAnswer({ ...unreadReading(api), select: same })
  return answer.state === 'ready' ? answer.value : undefined
}

// The messages of the member. `onRefused` hears about it when the server takes no reading.
export function useInbox({
  api,
  unreadOnly,
  onRefused,
}: {
  readonly api: InboxApi
  readonly unreadOnly: boolean
  readonly onRefused: () => void
}) {
  const unread = useUnread(api)
  const count = useKept(unreadReading(api))
  const list = usePages<NotificationPage>({
    kind: 'detail',
    name: [pages, unreadOnly],
    staleTime: 0,
    read: (cursor, signal) =>
      api.list({ unreadOnly, ...(cursor !== undefined && { cursor }) }, signal),
  })
  const enqueue = useQueue()
  const [busy, setBusy] = useState(false)
  // More are waiting than a moment ago, so the list lacks the newest ones.
  const [known, setKnown] = useState(unread)
  const [arrivals, setArrivals] = useState(0)
  if (unread !== known) {
    setKnown(unread)
    if (known !== undefined && unread !== undefined && unread > known)
      setArrivals(arrivals + 1)
  }
  const refresh = useEffectEvent(() => {
    void list.refresh()
  })
  useEffect(() => {
    if (arrivals > 0) refresh()
  }, [arrivals])

  // A message that was read stays where it is until the list is read again.
  function mark(isMeant: (one: Notification) => boolean) {
    const readAt = new Date().toISOString()
    list.change((page) => ({
      ...page,
      items: page.items.map((one) =>
        one.readAt === undefined && isMeant(one) ? { ...one, readAt } : one,
      ),
    }))
  }
  async function settle(sent: Promise<boolean>) {
    const taken = await sent
    if (!taken) {
      onRefused()
      await list.refresh()
    }
    await count.refresh()
  }
  return {
    answer: list.answer,
    more: list.more,
    unread: unread ?? 0,
    // All of them are on the way to be read.
    busy,
    read: ({ id, mergeCount, readAt }: Notification) => {
      if (readAt !== undefined) return
      mark((one) => one.id === id)
      count.change((current) => Math.max(0, current - 1))
      void enqueue(() => settle(api.read({ id, mergeCount })))
    },
    readAll: () => {
      if (busy) return
      setBusy(true)
      mark(() => true)
      void enqueue(() => settle(api.readAll())).finally(() => {
        setBusy(false)
      })
    },
  }
}
