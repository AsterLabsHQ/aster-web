import type { RefObject } from 'react'
import type { CalendarDate, WorkCalendar } from './calendar'

export type DateRangeLabels = {
  readonly startLabel: string
  readonly endLabel: string
  readonly placeholder: string
  readonly previousMonthLabel: string
  readonly nextMonthLabel: string
  readonly clearLabel: string
  readonly invalidDateText: string
  readonly invalidOrderText: string
  readonly todayLabel: string
  readonly inRangeLabel: string
  readonly nonWorkingLabel: string
}

// Ready ranges beside the calendar. A press takes one and closes the picker.
export type DateRangePresets = {
  readonly label: string
  readonly items: readonly {
    readonly id: string
    readonly label: string
    readonly start: CalendarDate
    readonly end: CalendarDate
  }[]
}

export type DateRangePickerProps = {
  presets?: DateRangePresets | undefined
  anchor: HTMLElement | null
  boundary?: HTMLElement | null | undefined
  hidden?: boolean | undefined
  inputRef?: RefObject<HTMLInputElement | null> | undefined
  returnFocus?: boolean | undefined
  label: string
  locale: string
  weekStartsOn: 0 | 1
  today: CalendarDate
  calendar: WorkCalendar
  labels: DateRangeLabels
  startText: string
  endText: string
  single?: boolean | undefined
  placeholder?: string | undefined
  allowClear?: boolean | undefined
  // Takes both dates or none, and asks for the missing one.
  whole?: boolean
  commitOnPick?: boolean | undefined
  error?: string | undefined
  conflictHint?: string | undefined
  onChange: (startText: string, endText: string, commit: boolean) => void
  onExit: (reason: 'enter' | 'escape' | 'tab' | 'shift-tab' | 'outside') => void
  onReveal?: (() => void) | undefined
  onFocusEditor?: (() => void) | undefined
  // Opened from a chart, which keeps its focus ring meanwhile.
  inChart?: boolean | undefined
}
