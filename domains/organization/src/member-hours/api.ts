import type { CancellationSignal } from '@aster/platform'

export type Member = { readonly id: string; readonly name: string }

export type Absence = {
  readonly startDate: string
  readonly endDate: string
  readonly minutes: number
}

type Availability = {
  readonly dailyMinutes?: number
  readonly absences: readonly Absence[]
}

type MemberHours = Availability & {
  readonly revision: number
}

export type Snapshot = MemberHours & {
  readonly standardDailyMinutes: number
}

export type Replacement = Availability & {
  readonly expectedRevision: number
}

export type HoursRefusal = 'gone' | 'forbidden' | 'invalid' | 'stale' | 'failed'

export type MemberHoursApi = {
  readonly members: (
    signal: CancellationSignal,
  ) => Promise<
    readonly (Member & { readonly kind: 'agent' | 'human' })[] | null
  >
  readonly read: (
    id: string,
    signal: CancellationSignal,
  ) => Promise<Snapshot | null>
  readonly replace: (
    id: string,
    body: Replacement,
  ) => Promise<MemberHours | HoursRefusal>
}
