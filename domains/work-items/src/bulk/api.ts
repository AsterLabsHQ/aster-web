import type { CancellationSignal } from '@aster/platform'
import type { RecordChange, RecordQuestion } from '../record/api'

export type BatchItem = { readonly id: string; readonly revision: string }
export type BatchSelection = {
  readonly configRevision: number
  readonly viewRevision?: string
  readonly total: number
  readonly items: readonly BatchItem[]
}

type Update = Pick<RecordChange, 'values' | 'assigneeIds' | 'schedule'>
type Transition = { readonly status: string } & Pick<
  RecordChange,
  'transitionValues'
>
export type BatchTransition = BatchItem & Transition
export type BatchNode = BatchItem & {
  readonly nodeId: string
  readonly attempt: number
} & (
    | ({ readonly action: 'confirm' } & Pick<RecordChange, 'values'>)
    | {
        readonly action: 'return'
        readonly targetNodeId: string
        readonly reason: string
      }
  )
export type LifecycleAction = 'archive' | 'restore' | 'delete' | 'recover'
type Selection<Item = BatchItem> = {
  readonly expectedConfigRevision: number
  readonly items: readonly Item[]
}
export type BatchInput =
  | ({ readonly action: 'update' } & Selection & Update)
  | ({ readonly action: 'update' } & Selection<
      BatchItem & Update & Pick<RecordChange, 'title'>
    >)
  | ({ readonly action: 'status' } & Selection<BatchTransition>)
  | ({ readonly action: 'node' } & Selection<BatchNode>)
  | ({ readonly action: LifecycleAction } & Selection)

export type BackgroundInput = Selection &
  (
    | ({ readonly action: 'update' } & Update)
    | ({ readonly action: 'transition' } & Transition)
    | { readonly action: 'archive' | 'delete' }
  )

export type BatchDecision = {
  readonly id: string
  readonly allowed: boolean
  readonly willArchive?: boolean
  readonly willChange?: boolean
  readonly code?: string
  readonly fieldErrors?: readonly {
    readonly fieldId?: string
    readonly property?: 'title' | 'assignees' | 'schedule'
    readonly code: string
  }[]
}
export type BatchPreview = {
  readonly configRevision: number
  readonly canApply: boolean
  readonly previewHash?: string
  readonly executionOrder?: readonly string[]
  readonly items: readonly BatchDecision[]
}
type BatchResult =
  | { readonly accepted: true }
  | {
      readonly items: readonly {
        readonly id: string
        readonly revision?: string
      }[]
    }

export type BatchJob = {
  readonly id: string
  readonly action: BackgroundInput['action']
  readonly status: 'queued' | 'running' | 'completed' | 'failed' | 'canceled'
  readonly totalItems: number
  readonly changedItems: number
  readonly rejectedItems: number
  readonly errorCode?: string
  readonly createdAt: string
  readonly finishedAt?: string
  readonly expiresAt: string
}
export type BatchRejection = { readonly id: string; readonly code: string }
type Answer<T> = Promise<T | string>
type JobRead<T> = (
  projectId: string,
  id: string,
  signal: CancellationSignal,
) => Answer<T>

export type BulkApi = {
  readonly workflows: (
    projectId: string,
    signal: CancellationSignal,
  ) => Promise<{
    readonly configRevision: number
    readonly types: readonly {
      readonly id: string
      readonly name: string
      readonly workflows: readonly {
        readonly id?: string
        readonly name?: string
        readonly statuses: readonly {
          readonly id: string
          readonly name: string
          readonly category: 'todo' | 'in_progress' | 'done'
        }[]
      }[]
    }[]
  }>
  readonly select: (
    projectId: string,
    query: Omit<RecordQuestion, 'projectId' | 'fieldIds'>,
    signal: CancellationSignal,
  ) => Answer<BatchSelection>
  readonly preview: (
    projectId: string,
    input: BatchInput,
    signal: CancellationSignal,
  ) => Answer<BatchPreview>
  readonly apply: (
    projectId: string,
    key: string,
    input: BatchInput,
    previewHash: string,
  ) => Answer<BatchResult>
  readonly create: (
    projectId: string,
    input: BackgroundInput,
  ) => Answer<BatchJob>
  readonly list: (
    projectId: string,
    signal: CancellationSignal,
  ) => Answer<readonly BatchJob[]>
  readonly read: JobRead<BatchJob>
  readonly rejections: JobRead<readonly BatchRejection[]>
  readonly cancel: (projectId: string, id: string) => Answer<BatchJob>
}
