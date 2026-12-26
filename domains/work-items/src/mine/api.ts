import type { CancellationSignal } from '@aster/platform'
import type { RecordSnapshot } from '../record/api'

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
}

export type WorkOrder = 'dueDate' | 'project'

export type MyWorkApi = {
  readonly list: (
    question: {
      readonly sort: WorkOrder
      readonly includeCompleted: boolean
      readonly cursor?: string
    },
    signal: CancellationSignal,
  ) => Promise<WorkPage>
}
