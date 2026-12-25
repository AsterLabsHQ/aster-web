// Where a bar lies in its week. The first line of a week holds the numbers of the days.
export const calendarColumns = [0, 1, 2, 3, 4, 5, 6] as const
export const calendarSpans = [1, 2, 3, 4, 5, 6, 7] as const
export const calendarLines = [
  0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19,
] as const

export type CalendarColumn = (typeof calendarColumns)[number]
export type CalendarSpan = (typeof calendarSpans)[number]
export type CalendarLine = (typeof calendarLines)[number]
