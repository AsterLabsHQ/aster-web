import type { OptionHue, WorkItemType } from '@aster/tokens'
import type { CalendarDate, WorkCalendar } from '@aster/ui'
import type { ReactNode, Ref } from 'react'

export type CalendarItem = {
  readonly id: string
  readonly title: string
  readonly type: WorkItemType
  readonly start: CalendarDate
  readonly end: CalendarDate
  // What its color stands for, such as a status.
  readonly color?:
    { readonly label: string; readonly hue: OptionHue } | undefined
  // This member may move it.
  readonly editable: boolean
  // The server has not answered yet.
  readonly pending?: boolean | undefined
}

export type CalendarScale = 'month' | 'week'

export type CalendarLabels = {
  readonly previous: string
  readonly next: string
  readonly today: string
  readonly loading: string
  readonly more: (count: number) => string
  readonly add: (day: string) => string
  // In the list of a day, which says the day already.
  readonly addHere: string
  // The shown days of a month or a week, above them.
  readonly month: (day: CalendarDate) => string
  // In the order of the columns: in full for a screen reader, and short for the eye.
  readonly weekdays: readonly { readonly name: string; readonly text: string }[]
  readonly dayNumber: (day: CalendarDate) => string
  readonly dayName: (day: CalendarDate) => string
  // Puts two parts of a spoken name together.
  readonly join: (first: string, second: string) => string
  readonly itemCount: (count: number) => string
  readonly emptyDay: string
  readonly dates: (start: CalendarDate, end: CalendarDate) => string
}

export type CalendarProps = {
  readonly label: string
  readonly weekStartsOn: 0 | 1
  readonly today: CalendarDate
  readonly calendar: WorkCalendar
  readonly labels: CalendarLabels
  readonly scale: CalendarScale
  // The day of the cursor. Its month or its week shows.
  readonly day: CalendarDate
  readonly onDayChange: (day: CalendarDate) => void
  // The items that touch the shown days, in the order of the view.
  readonly items: readonly CalendarItem[]
  readonly loading?: boolean | undefined
  readonly onRangeChange: (first: CalendarDate, last: CalendarDate) => void
  readonly opened?: string | undefined
  readonly onOpen: (id: string) => void
  // The caller shows the new dates as pending until the server answers.
  readonly onReschedule?:
    ((id: string, start: CalendarDate, end: CalendarDate) => void) | undefined
  readonly onCreate?:
    ((day: CalendarDate, opener: HTMLElement) => void) | undefined
  // Beside the buttons for the days, such as the choice of the scale.
  readonly toolbar?: ReactNode
  readonly focusRef?: Ref<HTMLElement> | undefined
}
