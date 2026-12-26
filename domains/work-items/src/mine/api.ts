import type { CancellationSignal } from '@aster/platform'
import type { RecordSnapshot } from '../record/api'

// Why the item waits. A node can wait for the member, for others or for its execution.
export const handlingStates = [
  'waiting_for_me',
  'in_progress',
  'waiting_for_others',
  'pending_execution',
  'frozen',
] as const
export type HandlingState = (typeof handlingStates)[number]

export type MyWorkItem = {
  readonly project: {
    readonly id: string
    readonly spaceId: string
    readonly name: string
  }
  readonly record: Pick<RecordSnapshot, 'id' | 'displayCode' | 'title'>
  readonly typeName: string
  readonly statusName?: string
  readonly statusColor?: string
  readonly statusCategory?: string
  readonly dueDate?: string
  readonly reasons: readonly {
    readonly kind: string
    readonly nodeName?: string
    readonly handlingState?: string
    readonly dueDate?: string
  }[]
}

export type WorkPage = {
  readonly items: readonly MyWorkItem[]
  readonly nextCursor?: string
  // The first page by date counts the entire result.
  readonly dueDates?: readonly {
    readonly dueDate?: string
    readonly count: number
  }[]
  // So does the first page for each state, whichever of them the question names.
  readonly summary?: {
    readonly waitingForMe: number
    readonly inProgress: number
    readonly waitingForOthers: number
    readonly pendingExecution: number
    readonly frozen: number
  }
}

export type WorkOrder = 'dueDate' | 'project'

export type WorkQuestion = {
  readonly sort: WorkOrder
  readonly includeCompleted: boolean
  // None means all of them.
  readonly handlingStates: readonly HandlingState[]
}

export type MyWorkApi = {
  readonly list: (
    question: WorkQuestion & { readonly cursor?: string },
    signal: CancellationSignal,
  ) => Promise<WorkPage>
}
