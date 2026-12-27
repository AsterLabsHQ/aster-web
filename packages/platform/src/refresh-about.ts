import { useScope, type Reading } from './query-scope'

// Reads again whatever the session keeps about one thing: the answers of the kind whose name
// goes on with `about` after its first word. A part that somebody adds later belongs to it
// by its name alone.
export function useRefreshAbout() {
  const { client, key } = useScope()
  return (
    kind: Reading<unknown>['kind'],
    about: readonly string[],
    // The first words of the answers that stay as they are.
    except: readonly string[] = [],
  ) => {
    const start = key(kind)
    return client.invalidateQueries({
      queryKey: start,
      predicate: ({ queryKey }) => {
        const [word, ...rest] = queryKey.slice(start.length)
        return (
          !except.some((one) => one === word) &&
          about.every((part, index) => rest.at(index) === part)
        )
      },
    })
  }
}
