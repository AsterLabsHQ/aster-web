import type { CancellationSignal } from '@aster/platform'

export type TimeEntry = {
  readonly id: string
  readonly projectId: string
  readonly projectName: string
  readonly recordId: string
  readonly recordTitle: string
  // Logged on a node of the item, not on the item itself.
  readonly nodeId?: string
  readonly workDate: string
  readonly minutes: number
  readonly description?: string
}

export type TimeDay = {
  readonly workDate: string
  readonly actualMinutes: number
  readonly standardMinutes: number
  // After the member's own daily time and absences.
  readonly availableMinutes?: number
}

export type TimePage = {
  readonly items: readonly TimeEntry[]
  readonly nextCursor?: string
  // Every page describes the whole period.
  readonly days: readonly TimeDay[]
  readonly totalActualMinutes: number
  readonly totalStandardMinutes: number
  readonly totalAvailableMinutes?: number
  readonly availableSaturationPercent?: string
}

export type MyTimeApi = {
  readonly list: (
    question: {
      readonly startDate: string
      readonly endDate: string
      readonly cursor?: string
    },
    signal: CancellationSignal,
  ) => Promise<TimePage>
}
