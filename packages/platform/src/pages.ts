import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query'

type Kept<Value> = InfiniteData<Value, string | undefined>

// The pages of one list in the cache of the session.
export function keptPages<Value>(client: QueryClient, queryKey: QueryKey) {
  function reading() {
    return client.isFetching({ queryKey, exact: true }) > 0
  }
  // Waits for the reading on the way. A new one would stop it, and with it the page that
  // a person asked for or the answer to a change.
  async function settled() {
    if (reading())
      await client.refetchQueries(
        { queryKey, exact: true },
        { cancelRefetch: false },
      )
  }
  return {
    settled,
    get: () => client.getQueryData<Kept<Value>>(queryKey)?.pages ?? [],
    // `update` can run twice: an answer on the way is older than the change and would
    // take its place. The answers after that one already know the change.
    change: (update: (page: Value, index: number) => Value) => {
      function apply() {
        client.setQueryData<Kept<Value>>(
          queryKey,
          (kept) => kept && { ...kept, pages: kept.pages.map(update) },
        )
      }
      apply()
      const cache = client.getQueryCache()
      const query = cache.find({ queryKey, exact: true })
      if (!query || query.state.fetchStatus === 'idle') return
      const stop = cache.subscribe((event) => {
        if (event.query !== query) return
        const action = event.type === 'updated' ? event.action.type : undefined
        const going = action !== 'fetch' && query.state.fetchStatus !== 'idle'
        if (event.type !== 'removed' && going) return
        stop()
        // A reading that failed changed nothing, and its error has to stay.
        if (action === 'success') apply()
      })
    },
    // Somebody still looks at the list, and the session goes on.
    shown: () =>
      client.getQueryCache().find({ queryKey, exact: true })?.isActive() ===
      true,
  }
}
