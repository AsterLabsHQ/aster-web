import type { CancellationSignal } from '@aster/platform'
import type { RecordPlace } from '../record/api'

// In the order of the page.
export const developmentKinds = ['pull_request', 'branch', 'commit'] as const
export type DevelopmentKind = (typeof developmentKinds)[number]

export const pullStates = ['open', 'draft', 'merged', 'closed'] as const
export type PullState = (typeof pullStates)[number]
export const newPullState: PullState = 'open'

// The address identifies it in the project. Only a pull request has a state.
export type NewDevelopmentLink = {
  readonly kind: DevelopmentKind
  readonly url: string
  readonly title: string
  readonly state?: PullState
}
export type DevelopmentLink = NewDevelopmentLink & {
  readonly id: string
  readonly updatedAt: string
}

export type DevelopmentRefusal =
  'forbidden' | 'gone' | 'limit' | 'invalid' | 'failed'

export type DevelopmentApi = {
  // The last updated one comes first.
  readonly list: (
    place: RecordPlace,
    signal: CancellationSignal,
  ) => Promise<readonly DevelopmentLink[]>
  // One that the project has already gets the new title and state on all of its items.
  readonly add: (
    place: RecordPlace,
    link: NewDevelopmentLink,
  ) => Promise<DevelopmentRefusal | undefined>
  readonly remove: (
    place: RecordPlace,
    id: string,
  ) => Promise<DevelopmentRefusal | undefined>
}
