import type { CancellationSignal } from '@aster/platform'

export type SpaceMember = {
  readonly id: string
  readonly name: string
  readonly kind: string
}

export const peopleOrders = [
  'allocated_minutes_desc',
  'allocated_minutes_asc',
  'scheduled_work_items_desc',
  'scheduled_work_items_asc',
] as const
export type PeopleOrder = (typeof peopleOrders)[number]

// The sums of one person over the asked days.
export type WorkloadSummary = {
  readonly memberId: string
  readonly name: string
  readonly scheduledCount: number
  // One of the dates or the estimate is missing.
  readonly incompleteCount: number
  readonly unscheduledCount: number
  // A decimal number. Without it nothing has an estimate.
  readonly allocatedMinutes?: string
  // Whole minutes for each of the asked days. Without them nothing has an estimate.
  readonly dailyMinutes?: readonly number[]
  // What fits into each day, for a person who differs from the others.
  readonly availableMinutes?: readonly number[]
}

// A part of a person's work: an item, a task below one, or a node of its workflow.
export type WorkloadItem = {
  readonly memberId: string
  readonly projectId: string
  readonly projectName: string
  readonly recordId: string
  readonly recordTitle: string
  readonly kind: string
  readonly nodeId?: string
  // The name of the node.
  readonly name: string
  readonly estimatedMinutes?: number
  // Days as `YYYY-MM-DD`. A node can have several stretches of work.
  readonly segments: readonly {
    readonly startDate?: string
    readonly dueDate?: string
    readonly estimatedMinutes?: number
  }[]
}

export type WorkloadPage = {
  readonly days: readonly {
    readonly date: string
    readonly working: boolean
    readonly availableMinutes: number
  }[]
  readonly members: readonly WorkloadSummary[]
  readonly items: readonly WorkloadItem[]
  readonly nextCursor?: string
}

export type WorkloadQuestion = {
  // Empty selects the whole space. Explicit selections stop at 100.
  readonly memberIds: readonly string[]
  readonly dateRange: { readonly startDate: string; readonly endDate: string }
  // `''`: every item.
  readonly search: string
  readonly onlyScheduled: boolean
  readonly order: PeopleOrder
}
// What the server answers in one question.
export const mostPeople = 100
export const mostDays = 366
export const mostText = 200

export type WorkloadApi = {
  readonly listMembers: (
    spaceId: string,
    signal: CancellationSignal,
  ) => Promise<readonly SpaceMember[]>
  readonly query: (
    spaceId: string,
    question: WorkloadQuestion,
    cursor: string | undefined,
    signal: CancellationSignal,
  ) => Promise<WorkloadPage>
}
