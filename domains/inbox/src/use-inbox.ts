import { currentDay } from '@aster/i18n'
import {
  useAnswer,
  useKept,
  usePages,
  useQueue,
  type Reading,
} from '@aster/platform'
import { useEffect, useEffectEvent, useState } from 'react'
import type {
  InboxApi,
  Notification,
  NotificationPage,
  Seen,
  UnreadApi,
} from './api'

const pages = 'inbox'
function unreadReading(api: UnreadApi): Reading<number> {
  return {
    kind: 'metadata',
    name: [pages, 'unread'],
    staleTime: 0,
    read: api.countUnread,
  }
}
const same = (count: number) => count

// How many messages wait, for as long as the member is here. `undefined`: nobody
// knows yet.
export function useUnread(api: UnreadApi) {
  const answer = useAnswer({
    ...unreadReading(api),
    every: 60_000,
    select: same,
  })
  return answer.state === 'ready' ? answer.value : undefined
}

// `at`: when it was read.
type ReadPage = NotificationPage & { readonly at: number }

// The version of each message that the person has read, as far as this page knows.
type Versions = ReadonlyMap<string, number>
export function isUnread(
  { id, mergeCount, readAt }: Notification,
  seen: Versions,
) {
  return readAt === undefined && (seen.get(id) ?? 0) < mergeCount
}

// The readings on their way. They go on when the person leaves the page.
function countReadings() {
  let waiting = 0
  return {
    start: () => {
      waiting += 1
    },
    // Whether it was the last one.
    end: () => {
      waiting -= 1
      return waiting === 0
    },
  }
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
  const number = useAnswer({ ...unreadReading(api), select: same })
  const count = useKept(unreadReading(api))
  const list = usePages<ReadPage>({
    kind: 'detail',
    name: [pages, unreadOnly],
    staleTime: 0,
    read: async (cursor, signal) => ({
      ...(await api.list(
        { unreadOnly, ...(cursor !== undefined && { cursor }) },
        signal,
      )),
      at: Date.now(),
    }),
  })
  const enqueue = useQueue()
  // The list keeps what the server said. This lies above it until the server confirms.
  const [seen, setSeen] = useState<Versions>(new Map())
  const [busy, setBusy] = useState(false)
  const [readings] = useState(countReadings)
  const [sending, setSending] = useState(0)
  // How often the list was found to be out of date.
  const [old, setOld] = useState(0)

  const first =
    list.answer.state === 'ready' ? list.answer.value.at(0) : undefined
  const unread =
    number.state === 'ready' ? number.value : (first?.unreadCount ?? 0)
  // More are waiting than a moment ago, and the list has not heard of them. While
  // readings are on their way the number says nothing about that.
  const [known, setKnown] = useState(unread)
  if (unread < known || (unread > known && sending === 0)) {
    setKnown(unread)
    if (first && unread > known && unread !== first.unreadCount) setOld(old + 1)
  }
  const refreshList = useEffectEvent(() => {
    void list.refresh()
  })
  useEffect(() => {
    if (old > 0) refreshList()
  }, [old])
  // The list also says how many wait. It can be older than the number, so the
  // server decides.
  const compare = useEffectEvent(() => {
    const kept = count.get()
    if (!first || sending > 0 || kept === undefined) return
    if (kept !== first.unreadCount) void count.refresh()
  })
  useEffect(() => {
    compare()
  }, [first?.at])

  function remember(read: readonly Seen[]) {
    setSeen((all) => {
      const next = new Map(all)
      for (const { id, mergeCount } of read)
        next.set(id, Math.max(next.get(id) ?? 0, mergeCount))
      return next
    })
  }
  // A later version that the person has read stays read.
  function forget(read: readonly Seen[]) {
    setSeen((all) => {
      const next = new Map(all)
      for (const { id, mergeCount } of read)
        if ((next.get(id) ?? 0) <= mergeCount) next.delete(id)
      return next
    })
  }
  // The number is asked for once, after the last of several readings.
  async function send(step: () => Promise<void>) {
    readings.start()
    setSending((waiting) => waiting + 1)
    await step()
    setSending((waiting) => waiting - 1)
    if (readings.end()) void count.refresh()
  }
  function askListAgain() {
    setOld((times) => times + 1)
  }
  async function readOne(one: Notification) {
    const { id, mergeCount } = one
    const outcome = await enqueue(() => api.read({ id, mergeCount }))
    if (outcome !== 'read') {
      forget([one])
      count.change((current) => current + 1)
      if (outcome === 'failed') onRefused()
      askListAgain()
      return
    }
    // For the next visit to the page, until the list is read again.
    const readAt = new Date().toISOString()
    list.change((page) => ({
      ...page,
      unreadCount: Math.max(0, page.unreadCount - 1),
      items: page.items.map((item) =>
        item.id === id && item.mergeCount === mergeCount
          ? { ...item, readAt }
          : item,
      ),
    }))
  }
  // Also what the person has not loaded. Each step runs only while the session of
  // this person goes on.
  async function readAll(shown: readonly Seen[]) {
    const versions = new Map(shown.map((one) => [one.id, one.mergeCount]))
    let cursor: string | undefined
    do {
      const from = cursor
      const page = await enqueue(() => api.listUnread(from))
      // What is new in a message on the screen stays unread.
      const items = page?.items.map(({ id, mergeCount }) => ({
        id,
        mergeCount: versions.get(id) ?? mergeCount,
      }))
      const taken =
        items !== undefined &&
        (items.length === 0 || (await enqueue(() => api.readMany(items))))
      if (!taken) {
        forget(shown)
        onRefused()
        break
      }
      cursor = page?.nextCursor
    } while (cursor !== undefined)
    // It also knows what happened meanwhile, and what was loaded.
    askListAgain()
  }
  return {
    answer: list.answer,
    more: list.more,
    // The day of the latest answer, because the page can stay open over night.
    today: currentDay(new Date(first?.at ?? 0)),
    seen,
    unread,
    // All of them are on the way to be read, or nobody has seen them yet.
    busy: busy || !first,
    read: (one: Notification) => {
      if (!isUnread(one, seen)) return
      remember([one])
      count.change((current) => Math.max(0, current - 1))
      void send(() => readOne(one))
    },
    readAll: () => {
      if (busy || !first) return
      const shown = list
        .get()
        .flatMap(({ items }) => items)
        .filter((one) => isUnread(one, seen))
      setBusy(true)
      remember(shown)
      void send(() => readAll(shown)).finally(() => {
        setBusy(false)
      })
    },
  }
}
