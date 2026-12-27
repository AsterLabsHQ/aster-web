import type { CancellationSignal } from '@aster/platform'

export type CalendarRule = {
  readonly date: string
  readonly working: boolean
  readonly repeatEveryDays?: number
  readonly untilDate?: string
}

type Settings = {
  readonly revision: number
  readonly workingWeekdays: readonly number[]
  readonly dailyWorkTimeLimitMinutes?: number
}

export type Published = Settings & {
  readonly standardDailyMinutes: number
  readonly holidayRegion?: string
  readonly rules?: readonly CalendarRule[]
  readonly canEdit?: boolean
}

export type CalendarInput = Settings & {
  readonly standardDailyMinutes?: number
  readonly holidayRegion: string
  readonly rules: readonly CalendarRule[]
}

export type PreviewRequest = {
  readonly startDate: string
  readonly endDate: string
  readonly calendar: CalendarInput
}

export type PreviewDay = {
  readonly date: string
  readonly working: boolean
  readonly source: 'weekday' | 'rule' | 'holiday'
  readonly holidayName?: string
}

type Preview = {
  readonly revision: number
  readonly holidayDataMissing?: boolean
  readonly missingHolidayYears?: readonly number[]
  readonly days: readonly PreviewDay[]
}

export type RegionYear = {
  readonly region: string
  readonly year: number
  readonly revision: number
}
type Holidays = {
  readonly days: readonly {
    readonly date: string
    readonly working: boolean
    readonly name: string
  }[]
}

export type CalendarRefusal = 'stale' | 'invalid' | 'forbidden' | 'failed'

export type WorkCalendarApi = {
  readonly current: (signal: CancellationSignal) => Promise<Published | null>
  readonly regions: (
    signal: CancellationSignal,
  ) => Promise<readonly RegionYear[] | null>
  readonly holidays: (
    region: string,
    year: number,
    signal: CancellationSignal,
  ) => Promise<Holidays | 'gone' | null>
  readonly preview: (
    input: PreviewRequest,
    signal: CancellationSignal,
  ) => Promise<Preview | 'invalid' | null>
  readonly update: (
    input: CalendarInput,
  ) => Promise<Published | CalendarRefusal>
}
