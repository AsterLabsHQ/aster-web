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
  async function repeat(apply: () => void) {
    while (reading()) {
      await settled()
      apply()
    }
  }
  return {
    settled,
    get: () => client.getQueryData<Kept<Value>>(queryKey)?.pages ?? [],
    // `update` can run twice: an answer on the way is older than the change and would
    // take its place.
    change: (update: (page: Value, index: number) => Value) => {
      function apply() {
        client.setQueryData<Kept<Value>>(
          queryKey,
          (kept) => kept && { ...kept, pages: kept.pages.map(update) },
        )
      }
      apply()
      void repeat(apply)
    },
    // Somebody still looks at the list, and the session goes on.
    shown: () =>
      client.getQueryCache().find({ queryKey, exact: true })?.isActive() ===
      true,
  }
}
