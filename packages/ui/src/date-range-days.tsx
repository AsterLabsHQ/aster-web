import { Button as BaseButton } from '@base-ui/react/button'
import { Fragment, type PointerEvent, type Ref } from 'react'
import { addDays, compareDates, type CalendarDate } from './calendar'
import { calendarName, dayState, monthWeeks } from './calendar-grid'
import { cn } from './cn'
import type { DateRangeLabels, DateRangePickerProps } from './date-range-types'

type Range = {
  readonly start: CalendarDate | undefined
  readonly end: CalendarDate | undefined
}

export type DateRangeDaysProps = Pick<
  DateRangePickerProps,
  'locale' | 'weekStartsOn' | 'today' | 'calendar' | 'labels'
> & {
  // The day that the keys move from. Its month shows.
  readonly cursor: CalendarDate
  readonly cursorRef: Ref<HTMLButtonElement>
  readonly range: Range
  // What the range would be with the day under the pointer.
  readonly band: Range
  readonly previewing: boolean
  // A single day is no start of anything.
  readonly single: boolean
  readonly onHover: (date: CalendarDate | undefined) => void
  readonly onChoose: (date: CalendarDate) => void
}

export function focusButton(event: PointerEvent<HTMLElement>) {
  event.preventDefault()
  event.currentTarget.focus({ preventScroll: true })
}

export function same(a: CalendarDate, b: CalendarDate) {
  return compareDates(a, b) === 0
}

function formatter(locale: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locale, {
    ...options,
    timeZone: 'UTC',
    calendar: 'gregory',
  })
}

export function monthName(locale: string, date: CalendarDate) {
  return calendarName(
    formatter(locale, { year: 'numeric', month: 'long' }),
    date,
  )
}

function weekdayNames(locale: string, first: 0 | 1) {
  const short = formatter(locale, { weekday: 'short' })
  const long = formatter(locale, { weekday: 'long' })
  const sunday = { year: 2024, month: 1, day: 7 }
  return Array.from({ length: 7 }, (_, index) => {
    const date = addDays(sunday, index + first)
    return { name: calendarName(long, date), text: calendarName(short, date) }
  })
}

function accessibleName(
  name: string,
  labels: DateRangeLabels,
  start: boolean,
  end: boolean,
  inside: boolean,
  today: boolean,
  nonWorking: boolean,
) {
  return [
    name,
    start && labels.startLabel,
    end && labels.endLabel,
    inside && labels.inRangeLabel,
    today && labels.todayLabel,
    nonWorking && labels.nonWorkingLabel,
  ]
    .filter(Boolean)
    .join(' ')
}

// The days of one month.
export function DateRangeDays({
  locale,
  weekStartsOn,
  today,
  calendar,
  labels,
  cursor,
  cursorRef,
  range,
  band: { start: from, end: to },
  previewing,
  single,
  onHover,
  onChoose,
}: DateRangeDaysProps) {
  const { start, end } = range
  const full = formatter(locale, { dateStyle: 'full' })
  function leave() {
    onHover(undefined)
  }
  function renderDay(value: CalendarDate | undefined, index: number) {
    if (!value)
      return (
        <Fragment key={index}>
          <td aria-hidden="true" />
        </Fragment>
      )
    const date = value
    const active = same(cursor, date)
    const marked = same(today, date)
    const nonWorking = calendar.isNonWorking(date)
    const muted = nonWorking || cursor.month !== date.month
    const { isStart, isEnd, inside } = dayState(date, start, end)
    const endpoint = isStart || isEnd
    const band = dayState(date, from, to)
    const inBand =
      band.inside ||
      ((band.isStart || band.isEnd) &&
        from !== undefined &&
        to !== undefined &&
        compareDates(from, to) <= 0)
    const fill = previewing ? 'bg-muted-hover' : 'bg-selected'
    const name = accessibleName(
      calendarName(full, date),
      labels,
      isStart && !single,
      isEnd,
      inside,
      marked,
      nonWorking,
    )
    function enter() {
      onHover(date)
    }
    function select() {
      onChoose(date)
    }
    return (
      <Fragment key={index}>
        <td
          aria-selected={endpoint}
          className={cn(
            'relative',
            inBand && fill,
            (band.isStart || band.isEnd) && 'rounded-sm',
          )}
        >
          {inBand && band.isStart !== band.isEnd && (
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute inset-y-0 w-2',
                fill,
                band.isStart ? 'right-0' : 'left-0',
              )}
            />
          )}
          <BaseButton
            type="button"
            aria-label={name}
            ref={active ? cursorRef : undefined}
            tabIndex={active ? 0 : -1}
            onPointerDown={focusButton}
            onPointerEnter={enter}
            onPointerLeave={leave}
            onClick={select}
            className={cn(
              'relative flex h-7 w-full cursor-pointer items-center justify-center rounded-sm tabular-nums focus-visible:-outline-offset-2',
              endpoint
                ? 'border border-ring bg-primary font-medium text-primary-foreground focus-visible:outline-primary-foreground'
                : muted
                  ? 'text-muted-foreground'
                  : 'text-foreground',
              !endpoint && !inBand && 'hover:bg-accent',
            )}
          >
            {date.day}
            {marked && (
              <span
                aria-hidden="true"
                className="absolute bottom-0.5 size-1 rounded-full bg-current"
              />
            )}
          </BaseButton>
        </td>
      </Fragment>
    )
  }
  function renderWeek(week: (CalendarDate | undefined)[], index: number) {
    return (
      <Fragment key={index}>
        <tr className="grid grid-cols-7 overflow-hidden rounded-sm">
          {week.map(renderDay)}
        </tr>
      </Fragment>
    )
  }
  function renderWeekday(day: { name: string; text: string }) {
    return (
      <Fragment key={day.name}>
        <th
          aria-label={day.name}
          className="flex h-7 items-center justify-center text-caption text-muted-foreground"
        >
          {day.text}
        </th>
      </Fragment>
    )
  }
  return (
    <table
      className="block w-full"
      role="grid"
      aria-label={monthName(locale, cursor)}
    >
      <thead className="block">
        <tr className="grid grid-cols-7">
          {weekdayNames(locale, weekStartsOn).map(renderWeekday)}
        </tr>
      </thead>
      <tbody className="grid gap-0.5">
        {monthWeeks(cursor, weekStartsOn).map(renderWeek)}
      </tbody>
    </table>
  )
}
