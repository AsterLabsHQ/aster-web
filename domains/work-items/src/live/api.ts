import type { CancellationSignal } from '@aster/platform'

export type ChangesPage = {
  readonly cursor: string
  // There are more changes already.
  readonly hasMore: boolean
  readonly configRevision: number
  readonly items: readonly { readonly id: string; readonly revision: string }[]
  // Those of the shown items that are archived, deleted or hidden now.
  readonly unavailableIds: readonly string[]
}

export type ChangesApi = {
  readonly changes: (
    projectId: string,
    // The cursor of the last answer, and the items that the page shows.
    question: { readonly cursor?: string; readonly ids: readonly string[] },
    signal: CancellationSignal,
  ) => Promise<ChangesPage | 'expired' | 'gone' | 'failed'>
}
