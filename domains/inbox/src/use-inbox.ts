import { currentDay } from '@aster/i18n'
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
    staleTime: 0,
    read: api.countUnread,
  }
}
const same = (count: number) => count

// How many messages wait, for as long as the member is here. `undefined`: nobody
// knows yet.
export function useUnread(api: InboxApi) {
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
type Seen = ReadonlyMap<string, number>
export function isUnread({ id, mergeCount, readAt }: Notification, seen: Seen) {
  return readAt === undefined && (seen.get(id) ?? 0) < mergeCount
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
  const [seen, setSeen] = useState<Seen>(new Map())
  const [busy, setBusy] = useState(false)
  const [sending, setSending] = useState(0)
  // How often the list and the number were found to be out of date.
  const [old, setOld] = useState({ list: 0, count: 0 })

  const first =
    list.answer.state === 'ready' ? list.answer.value.at(0) : undefined
  const unread =
    number.state === 'ready' ? number.value : (first?.unreadCount ?? 0)
  // More are waiting than a moment ago, and the list has not heard of them.
  const [known, setKnown] = useState(unread)
  if (unread !== known) {
    setKnown(unread)
    if (first && unread > known && unread !== first.unreadCount)
      setOld({ ...old, list: old.list + 1 })
  }
  const refreshList = useEffectEvent(() => {
    void list.refresh()
  })
  useEffect(() => {
    if (old.list > 0) refreshList()
  }, [old.list])
  const refreshCount = useEffectEvent(() => {
    void count.refresh()
  })
  useEffect(() => {
    if (old.count > 0 && sending === 0) refreshCount()
  }, [old.count, sending])
  // An answer to the list also says how many wait.
  const agree = useEffectEvent(() => {
    const kept = count.get()
    if (!first || sending > 0 || kept === undefined) return
    if (kept !== first.unreadCount) count.change(() => first.unreadCount)
  })
  useEffect(() => {
    agree()
  }, [first?.at])

  function remember(read: readonly Notification[]) {
    setSeen(
      (all) =>
        new Map([
          ...all,
          ...read.map((one) => [one.id, one.mergeCount] as const),
        ]),
    )
  }
  function forget(read: readonly Notification[]) {
    setSeen((all) => {
      const ids = new Set(read.map(({ id }) => id))
      return new Map([...all].filter(([id]) => !ids.has(id)))
    })
  }
  // The number is asked for once, after the last of several readings.
  async function send(step: () => Promise<void>) {
    setSending((waiting) => waiting + 1)
    await step()
    setSending((waiting) => waiting - 1)
    setOld((times) => ({ ...times, count: times.count + 1 }))
  }
  function askListAgain() {
    setOld((times) => ({ ...times, list: times.list + 1 }))
  }
  async function readOne(one: Notification) {
    const { id, mergeCount } = one
    const outcome = await enqueue(() => api.read({ id, mergeCount }))
    if (outcome === 'failed') {
      forget([one])
      count.change((current) => current + 1)
      onRefused()
    }
    if (outcome !== 'read') {
      askListAgain()
      return
    }
    // For the next visit to the page, until the list is read again.
    const readAt = new Date().toISOString()
    list.change((page) => ({
      ...page,
      items: page.items.map((item) =>
        item.id === id && item.mergeCount === mergeCount
          ? { ...item, readAt }
          : item,
      ),
    }))
  }
  async function readAll(shown: readonly Notification[]) {
    let cursor: string | undefined
    do {
      const from = cursor
      // Each step runs only while the session of this person goes on.
      const taken = await enqueue(() => api.readMany(from))
      if (!taken) {
        forget(shown)
        onRefused()
        break
      }
      cursor = taken.nextCursor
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
    // All of them are on the way to be read.
    busy,
    read: (one: Notification) => {
      if (!isUnread(one, seen)) return
      remember([one])
      count.change((current) => Math.max(0, current - 1))
      void send(() => readOne(one))
    },
    readAll: () => {
      if (busy) return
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
