import { QueryClientProvider, useQuery } from '@tanstack/react-query'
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

// Reads from the server, for as long as the component is on the screen.
export function useAnswer<Value, Shown = Value>({
  kind,
  name,
  staleTime,
  read,
  select,
}: {
  kind: Parameters<Queries['key']>[0]
  // Identifies the answer within the session.
  name: readonly unknown[]
  staleTime: number
  read: (signal: CancellationSignal) => Promise<Value>
  select: (value: Value) => Shown
}): Answer<Shown> {
  const queries = useContext(Scope)
  if (!queries) throw new Error('QUERY_SCOPE')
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
