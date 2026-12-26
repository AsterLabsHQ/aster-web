import type { CancellationSignal } from '@aster/platform'

// Counts code points of the text, the end excluded.
type Range = { readonly start: number; readonly end: number }

export type Found = {
  readonly id: string
  readonly spaceId: string
  readonly title: string
  // An excerpt in its original spelling, with runs of whitespace collapsed.
  readonly match?: {
    readonly place: 'title' | 'body'
    readonly text: string
    readonly ranges: readonly Range[]
  }
}
export type FoundItem = Found & {
  readonly displayCode?: string
  readonly projectId: string
  readonly done: boolean
}

export type SearchResult = {
  readonly items: readonly FoundItem[]
  readonly projects: readonly Found[]
  // The server has more than these.
  readonly partial: boolean
}

export type SearchApi = {
  readonly find: (
    query: string,
    signal: CancellationSignal,
  ) => Promise<SearchResult>
  // What the member opened, the latest first.
  readonly recent: (signal: CancellationSignal) => Promise<readonly FoundItem[]>
  readonly visit: (item: {
    readonly projectId: string
    readonly recordId: string
  }) => Promise<void>
}
