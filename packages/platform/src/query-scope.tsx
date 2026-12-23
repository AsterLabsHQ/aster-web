import {
  QueryClientProvider,
  useInfiniteQuery,
  useQuery,
} from '@tanstack/react-query'
import { createContext, useContext, type ReactNode } from 'react'
import type { queryScope } from './query-cache'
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
    set: (value: Value) => {
      // An answer on the way is older than the value.
      void client.cancelQueries({ queryKey })
      client.setQueryData<Value>(queryKey, value)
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
  readonly more?: { readonly busy: boolean; readonly onLoad: () => void }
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
  const { data, isFetching, isFetchingNextPage, hasNextPage } = pages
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
        onLoad: () => {
          if (!isFetchingNextPage) void pages.fetchNextPage()
        },
      },
    }),
    refresh: () => queries.client.invalidateQueries({ queryKey }),
  }
}
