import {
  type InfiniteData,
  QueryClientProvider,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'
import { createContext, useContext, useState, type ReactNode } from 'react'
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

function useScope() {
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

// One answer of the server within the session.
export type Reading<Value> = {
  readonly kind: Parameters<Queries['key']>[0]
  readonly name: readonly unknown[]
  readonly staleTime: number
  readonly read: (signal: CancellationSignal) => Promise<Value>
}

// Reads from the server, for as long as the component is on the screen.
export function useAnswer<Value, Shown = Value>({
  kind,
  name,
  staleTime,
  read,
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
    // Reads again. What is on the screen stays there meanwhile.
    refresh: () => client.invalidateQueries({ queryKey }),
  }
}

type Page = { readonly nextCursor?: string }

// A list that the server gives in pages, the newest first.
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
    hasNextPage,
  } = pages
  type Kept = InfiniteData<Value, string | undefined>
  // A new reading would stop the one on the way, and with it the page that a person
  // asked for or the answer to a change.
  async function settled() {
    if (client.isFetching({ queryKey }) > 0)
      await client.refetchQueries({ queryKey }, { cancelRefetch: false })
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
        busy: isFetchingNextPage,
        failed: isFetchNextPageError,
        onLoad: () => {
          if (!isFetchingNextPage)
            void settled().then(() => pages.fetchNextPage())
        },
      },
    }),
    get: () => client.getQueryData<Kept>(queryKey)?.pages ?? [],
    change: (update) => {
      client.setQueryData<Kept>(
        queryKey,
        (kept) => kept && { ...kept, pages: kept.pages.map(update) },
      )
    },
    refresh: async () => {
      await settled()
      await client.invalidateQueries({ queryKey })
    },
  }
}
