import type { CancellationSignal } from '@aster/platform'
import type { ReactNode } from 'react'

export type Assignment = 'assignee' | 'roles' | 'nodeOwners'
export type Selection = {
  readonly memberId: string
  readonly successorId: string
  readonly kinds: Assignment[]
  readonly typeIds?: string[]
}
export type Rejection = { readonly id: string; readonly code: string }

export type Preview = {
  readonly eligibleItems: number
  readonly assigneeItems: number
  readonly roleItems: number
  readonly nodeOwnerItems: number
  readonly soleActiveNodeItems: number
  readonly hiddenItems: number
  readonly blockedItems: number
  readonly rejections: readonly Rejection[]
  readonly previewHash: string
}
export type Batch = {
  readonly id: string
  readonly status: 'queued' | 'running' | 'completed' | 'failed' | 'canceled'
  readonly totalItems: number
  readonly changedItems: number
  readonly rejectedItems: number
  readonly errorCode?: string
}

export type Refusal =
  | 'changed'
  | 'busy'
  | 'members'
  | 'types'
  | 'kinds'
  | 'forbidden'
  | 'gone'
  | 'connection'
  | 'failed'

type Answer<T> = Promise<T | Refusal>
export type HandoverApi = {
  readonly preview: (
    projectId: string,
    input: Selection,
    signal: CancellationSignal,
  ) => Answer<Preview>
  readonly start: (
    projectId: string,
    input: Selection & { previewHash: string },
  ) => Answer<Batch>
  readonly batch: (
    projectId: string,
    id: string,
    signal: CancellationSignal,
  ) => Answer<Batch>
  readonly rejections: (
    projectId: string,
    id: string,
    signal: CancellationSignal,
  ) => Answer<readonly Rejection[]>
  readonly watch: (
    id: string,
    render: (finish: () => void) => ReactNode,
  ) => void
}
