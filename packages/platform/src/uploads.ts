import { useSyncExternalStore } from 'react'
import { ResourceOwner, type CancellationSignal } from './resource-owner'

// A file that a person chose. Only the calls to the server read its bytes.
export type LocalFile = {
  readonly name: string
  readonly size: number
  // The media type that the browser reads from the name.
  readonly type: string
}

export type UploadApi<Reason> = {
  readonly newKey: () => string
  // The same key goes on where the last try stopped. Whoever stops it wants nothing
  // to stay on the server.
  readonly send: (
    file: LocalFile,
    options: {
      readonly key: string
      readonly signal: CancellationSignal
      readonly onProgress: (sent: number) => void
    },
  ) => Promise<{ readonly id: string } | { readonly refused: Reason }>
  // Nobody uses this one after all.
  readonly discard: (id: string) => void
}

export type Uploading<Reason> = {
  readonly key: string
  readonly file: LocalFile
  readonly state:
    | { readonly phase: 'waiting' }
    // All bytes are out as soon as `sent` is the size. The server checks them then.
    | { readonly phase: 'sending'; readonly sent: number }
    | { readonly phase: 'ready'; readonly id: string }
    | { readonly phase: 'failed'; readonly reason: Reason }
}

// How many files go out at a time.
const together = 2
const none: readonly never[] = []

// The files on their way, by the place that wants them, such as the draft of a comment.
// They go on while the person looks at something else on the page.
export function createUploads<Reason>(api: UploadApi<Reason>) {
  const places = new Map<string, readonly Uploading<Reason>[]>()
  const owners = new Map<string, ResourceOwner>()
  const listeners = new Set<() => void>()

  function put(place: string, next: readonly Uploading<Reason>[]) {
    if (next.length === 0) places.delete(place)
    else places.set(place, next)
    for (const listener of listeners) listener()
  }
  function of(place: string) {
    return places.get(place) ?? none
  }
  function change(
    place: string,
    key: string,
    state: Uploading<Reason>['state'],
  ) {
    put(
      place,
      of(place).map((one) => (one.key === key ? { ...one, state } : one)),
    )
  }
  async function send(place: string, { key, file }: Uploading<Reason>) {
    const owner = new ResourceOwner()
    owners.set(key, owner)
    change(place, key, { phase: 'sending', sent: 0 })
    await owner.run(
      (signal) =>
        api.send(file, {
          key,
          signal,
          onProgress: (sent) => {
            if (!signal.aborted) change(place, key, { phase: 'sending', sent })
          },
        }),
      (answer) => {
        change(
          place,
          key,
          'id' in answer
            ? { phase: 'ready', id: answer.id }
            : { phase: 'failed', reason: answer.refused },
        )
      },
    )
    owners.delete(key)
    advance()
  }
  function advance() {
    for (const [place, list] of places)
      for (const one of list) {
        if (owners.size >= together) return
        if (one.state.phase === 'waiting') void send(place, one)
      }
  }
  function drop({ key, state }: Uploading<Reason>) {
    if (state.phase === 'ready') api.discard(state.id)
    owners.get(key)?.dispose()
  }

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    of,
    add: (place: string, files: readonly LocalFile[]) => {
      put(place, [
        ...of(place),
        ...files.map((file) => ({
          key: api.newKey(),
          file,
          state: { phase: 'waiting' as const },
        })),
      ])
      advance()
    },
    retry: (place: string, key: string) => {
      change(place, key, { phase: 'waiting' })
      advance()
    },
    remove: (place: string, key: string) => {
      const found = of(place).find((one) => one.key === key)
      if (found === undefined) return
      put(
        place,
        of(place).filter((one) => one !== found),
      )
      drop(found)
    },
    // The person gave up what they belong to.
    clear: (place: string) => {
      const all = of(place)
      put(place, none)
      all.forEach(drop)
    },
    discard: api.discard,
    // What they belong to is on its way with them.
    take: (place: string) => {
      put(place, none)
    },
    dispose: () => {
      const all = [...places.values()].flat()
      places.clear()
      all.forEach(drop)
    },
  }
}
export type Uploads<Reason> = ReturnType<typeof createUploads<Reason>>

export function useUploads<Reason>(uploads: Uploads<Reason>, place: string) {
  return useSyncExternalStore(uploads.subscribe, () => uploads.of(place))
}
