import {
  QueryClientProvider,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { keptPages } from './pages'
import { createPresence } from './presence'
import type { queryScope } from './query-cache'
import { createQueue } from './queue'
import type { CancellationSignal } from './resource-owner'

type Queries = ReturnType<typeof queryScope>
const Scope = createContext<Queries | undefined>(undefined)

// Everything below reads the cache of this session.
export function QueryScope({
  queries,
  children,
}: {
  queries: Queries
  children: ReactNode
}) {
  return (
    <Scope value={queries}>
      <QueryClientProvider client={queries.client}>
        {children}
      </QueryClientProvider>
    </Scope>
  )
}

export type Answer<Value> =
  | { readonly state: 'loading' }
  | { readonly state: 'failed'; readonly onRetry: () => void }
  | { readonly state: 'ready'; readonly value: Value }

export function useScope() {
  const queries = useContext(Scope)
  if (!queries) throw new Error('QUERY_SCOPE')
  return queries
}

// Runs one step after the other. A step that waits when the session ends never runs,
// so nothing is sent in the name of the next person.
export function useQueue() {
  const { isActive } = useScope()
  const [enqueue] = useState(createQueue)
  return <Value,>(step: () => Promise<Value>) =>
    enqueue(() => (isActive() ? step() : new Promise<never>(() => undefined)))
}

// Whether the component is still on the screen. What follows a request must not
// take somebody away from the page that they went to meanwhile.
export function useOnScreen() {
  const [presence] = useState(createPresence)
  useEffect(() => presence.enter(), [presence])
  return presence.isPresent
}

// One answer of the server within the session.
export type Reading<Value> = {
  readonly kind: Parameters<Queries['key']>[0]
  readonly name: readonly unknown[]
  readonly staleTime: number
  readonly read: (signal: CancellationSignal) => Promise<Value>
  // Reads again after this time, in milliseconds, while the page is in front.
  readonly every?: number
}

// Reads from the server, for as long as the component is on the screen.
export function useAnswer<Value, Shown = Value>({
  kind,
  name,
  staleTime,
  read,
  every = 0,
  select,
}: Reading<Value> & {
  readonly select: (value: Value) => Shown
}): Answer<Shown> {
  const queries = useScope()
  const { data, isFetching, refetch } = useQuery({
    queryKey: queries.key(kind, ...name),
    queryFn: ({ signal }) => read(signal),
    select,
    staleTime,
    refetchInterval: every > 0 && every,
  })
  // A later reading that fails leaves the last answer on the screen.
  if (data !== undefined) return { state: 'ready', value: data }
  if (isFetching) return { state: 'loading' }
  return {
    state: 'failed',
    onRetry: () => {
      void refetch()
    },
  }
}

// The copy of an answer that the session keeps. A save that the server confirmed
// goes into it, so the page does not have to read everything again.
export function useKept<Value>({
  kind,
  name,
  read,
}: Pick<Reading<Value>, 'kind' | 'name' | 'read'>) {
  const { client, key } = useScope()
  const queryKey = key(kind, ...name)
  return {
    get: () => client.getQueryData<Value>(queryKey),
    // Without a kept answer there is nothing to change.
    change: (update: (value: Value) => Value) => {
      // An answer on the way is older than the change.
      void client.cancelQueries({ queryKey })
      client.setQueryData<Value>(queryKey, (value) =>
        value === undefined ? undefined : update(value),
      )
    },
    // Reads again and tells what came. `undefined`: nothing did.
    read: () =>
      client
        .query({ queryKey, queryFn: ({ signal }) => read(signal) })
        .catch(() => undefined),
    // Reads again. What is on the screen stays there meanwhile.
    refresh: () => client.invalidateQueries({ queryKey }),
  }
}

// Reads everything again: at once what is on the screen, the rest when it is shown.
export function useRefresh() {
  const { client } = useScope()
  return () => client.invalidateQueries()
}

// Reads one answer again, and those whose name goes on from there. The rest stays as it is,
// with what is on its way.
export function useRefreshOf() {
  const { client, key } = useScope()
  return ({ kind, name }: Pick<Reading<unknown>, 'kind' | 'name'>) =>
    client.invalidateQueries({ queryKey: key(kind, ...name) })
}

// Drops what is not on the screen. The page that shows it next waits for a new answer
// instead of showing one that is known to be wrong.
export function useForget() {
  const { client } = useScope()
  return () => {
    client.removeQueries({ type: 'inactive' })
  }
}

type Page = { readonly nextCursor?: string }

// The pages that the session keeps of any list, also of one that is not on the screen.
export function useKeptPages() {
  const { client, key } = useScope()
  return <Value extends Page>({
    kind,
    name,
  }: Pick<Reading<Value>, 'kind' | 'name'>) => {
    const { get, change } = keptPages<Value>(client, key(kind, ...name))
    return { get, change }
  }
}

// A list that the server gives in pages.
export function usePages<Value extends Page>({
  kind,
  name,
  staleTime,
  read,
}: Omit<Reading<Value>, 'read'> & {
  readonly read: (
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<Value>
}): {
  readonly answer: Answer<readonly Value[]>
  readonly more?: {
    readonly busy: boolean
    // The last attempt brought nothing.
    readonly failed: boolean
    readonly onLoad: () => void
  }
  // All pages are on their way again.
  readonly refreshing: boolean
  // That brought nothing. The pages from before stay.
  readonly stale: boolean
  // The pages that the session keeps.
  readonly get: () => readonly Value[]
  readonly change: (update: (page: Value, index: number) => Value) => void
  readonly refresh: () => Promise<void>
} {
  const queries = useScope()
  const queryKey = queries.key(kind, ...name)
  const pages = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => read(pageParam, signal),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ nextCursor }) => nextCursor,
    staleTime,
  })
  const { client } = queries
  const {
    data,
    isFetching,
    isFetchingNextPage,
    isFetchNextPageError,
    isRefetchError,
    hasNextPage,
  } = pages
  const kept = keptPages<Value>(client, queryKey)
  // One reading after the other, because the later one would stop the one before it.
  const enqueue = useQueue()
  const [asked, setAsked] = useState(false)
  const busy = asked || isFetchingNextPage
  async function next() {
    await kept.settled()
    if (!kept.shown()) return
    const page = pages.fetchNextPage()
    // From here on the reading says itself that it is busy, and stops with its answer.
    setAsked(false)
    await page
  }
  function retry() {
    void pages.refetch()
  }
  return {
    answer: data
      ? { state: 'ready', value: data.pages }
      : isFetching
        ? { state: 'loading' }
        : { state: 'failed', onRetry: retry },
    ...(hasNextPage && {
      more: {
        busy,
        failed: isFetchNextPageError,
        onLoad: () => {
          if (busy) return
          setAsked(true)
          void enqueue(next).finally(() => {
            setAsked(false)
          })
        },
      },
    }),
    refreshing: data !== undefined && isFetching && !isFetchingNextPage,
    stale: isRefetchError,
    get: kept.get,
    change: kept.change,
    refresh: () =>
      enqueue(async () => {
        await kept.settled()
        await client.invalidateQueries({ queryKey })
      }),
  }
}
