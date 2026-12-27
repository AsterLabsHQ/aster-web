import type { Next } from '@aster/platform'
import type { ChangesApi } from './api'

// What changed since the page last heard of it.
export type News = {
  // Nobody knows what changed, so everything can be old.
  readonly everything: boolean
  // The revision that each changed item has now.
  readonly items: ReadonlyMap<string, string>
  readonly unavailable: ReadonlySet<string>
  readonly configRevision: number
}

export type Listener = {
  // The items that it shows.
  readonly ids: () => readonly string[]
  readonly onNews: (news: News) => void
}

// What one question can name.
const mostNamed = 500

// Follows the changes of a project. The first answer only says where to start, because the
// page reads its data at the same time.
export function createFeed(
  read: (
    question: Parameters<ChangesApi['changes']>[1],
    signal: Parameters<ChangesApi['changes']>[2],
  ) => ReturnType<ChangesApi['changes']>,
) {
  let cursor: string | undefined
  // The server no longer knows the place where we were.
  let lost = false
  let items = new Map<string, string>()
  let unavailable = new Set<string>()
  return async (
    listeners: ReadonlySet<Listener>,
    signal: Parameters<ChangesApi['changes']>[2],
  ): Promise<Next> => {
    const ids = new Set([...listeners].flatMap((one) => one.ids()))
    const answer = await read(
      {
        ...(cursor !== undefined && { cursor }),
        ids: [...ids].slice(0, mostNamed),
      },
      signal,
    )
    if (signal.aborted) return 'stop'
    function tell(everything: boolean, configRevision: number) {
      const news = { everything, items, unavailable, configRevision }
      items = new Map()
      unavailable = new Set()
      for (const { onNews } of [...listeners]) onNews(news)
    }
    if (answer === 'expired') {
      if (cursor === undefined) return 'failed'
      cursor = undefined
      lost = true
      return 'again'
    }
    if (answer === 'gone') {
      // The pages read again and find out by themselves.
      if (cursor !== undefined) tell(true, 0)
      return 'stop'
    }
    if (answer === 'failed') return 'failed'
    const first = cursor === undefined
    cursor = answer.cursor
    if (first) {
      if (lost) tell(true, answer.configRevision)
      lost = false
      return 'later'
    }
    for (const { id, revision } of answer.items) items.set(id, revision)
    for (const id of answer.unavailableIds) unavailable.add(id)
    // Several answers in a row are one piece of news.
    if (answer.hasMore) return 'again'
    tell(false, answer.configRevision)
    return 'later'
  }
}

// Whether a list with these rows shows something old. Its own saves have the revision
// already. An item that it does not show can belong to it now.
export function listChanged(
  { everything, items, unavailable }: News,
  revisionOf: (id: string) => string | undefined,
) {
  return (
    everything ||
    unavailable.size > 0 ||
    [...items].some(([id, revision]) => revisionOf(id) !== revision)
  )
}

// What an open item has to read again. The same revision means that something around the
// item is different, such as a comment.
export function itemChanged(
  { everything, items, unavailable }: News,
  id: string,
  revision: string | undefined,
) {
  const now = items.get(id)
  if (everything || unavailable.has(id)) return 'item'
  if (now === undefined) return
  return now === revision ? 'around' : 'item'
}

// Holds something back while somebody edits, so the editor keeps the state that it began
// with. The last wish counts.
export function createPatience() {
  let busy = false
  let wish: (() => void) | undefined
  return {
    run: (task: () => void) => {
      if (busy) wish = task
      else task()
    },
    setBusy: (next: boolean) => {
      busy = next
      if (busy || !wish) return
      const task = wish
      wish = undefined
      task()
    },
  }
}
