import { Button as BaseButton } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import { Fragment, useState, type KeyboardEvent, type ReactNode } from 'react'
import { daysInMonth, type CalendarDate } from './calendar'
import { CalendarNavigation } from './calendar-frame'
import { monthWeeks, moveDay } from './calendar-grid'
import { dayNames, monthName, weekdayNames } from './calendar-names'
import { useRequestedFocus } from './form-control'

export function CalendarPreviewLayout({
  children,
  preview,
}: {
  children: ReactNode
  preview: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start gap-5 py-4 wrap-anywhere">
      <div className="w-100 min-w-0 grow">{children}</div>
      <div className="w-120 min-w-0 grow">{preview}</div>
    </div>
  )
}

type Day = {
  readonly date: string
  readonly label: string
  readonly detail?: string | undefined
  readonly off: boolean
}
type MonthProps = {
  readonly locale: string
  readonly month: CalendarDate
  readonly days: readonly Day[]
  readonly weekStartsOn: 0 | 1
  readonly previousLabel: string
  readonly nextLabel: string
  readonly firstYear: number
  readonly lastYear: number
  readonly onMonthChange: (date: CalendarDate) => void
}

const dayBox = cva(
  'grid min-h-12 w-full cursor-pointer content-start gap-0.5 rounded-sm p-1 text-left text-caption focus-visible:-outline-offset-2',
  {
    variants: {
      chosen: {
        true: 'bg-selected text-selected-foreground',
        false: 'hover:bg-accent',
      },
      off: { true: '', false: '' },
    },
    compoundVariants: [
      { chosen: false, off: false, class: 'bg-card text-foreground' },
      { chosen: false, off: true, class: 'bg-sunken text-muted-foreground' },
    ],
  },
)

function description(name: string, day: Day) {
  return [name, day.label, day.detail].filter(Boolean).join(' ')
}

// APG data grid with one focusable button per populated cell, like the date picker.
function Days({
  month,
  locale,
  days,
  weekStartsOn,
}: Pick<MonthProps, 'month' | 'locale' | 'days' | 'weekStartsOn'>) {
  const [cursor, select] = useState<{ day: number; focus?: object }>({
    day: month.day,
  })
  const active = useRequestedFocus<HTMLButtonElement>(cursor.focus)
  const names = dayNames(locale)
  const current = { ...month, day: cursor.day }
  const selected = days.at(cursor.day - 1)
  const last = daysInMonth(month.year, month.month)
  function move(event: KeyboardEvent<HTMLElement>) {
    const { key, ctrlKey } = event
    const next = moveDay(current, key, weekStartsOn)
    if (!next) return
    event.preventDefault()
    const within = next.month === month.month
    const firstDay =
      key === 'PageUp' || ((ctrlKey || !within) && key === 'Home')
    const lastDay =
      key === 'PageDown' || ((ctrlKey || !within) && key === 'End')
    const day = firstDay ? 1 : lastDay ? last : within ? next.day : cursor.day
    select({ day, focus: {} })
  }
  function cell(date: CalendarDate | undefined, column: number) {
    const value =
      date?.month === month.month ? days.at(date.day - 1) : undefined
    if (!date || !value)
      return (
        <Fragment key={column}>
          <td aria-hidden="true" />
        </Fragment>
      )
    const chosen = cursor.day === date.day
    const { off } = value
    return (
      <Fragment key={value.date}>
        <td aria-selected={chosen} className="min-w-0">
          <BaseButton
            type="button"
            ref={chosen ? active : undefined}
            tabIndex={chosen ? 0 : -1}
            onClick={() => {
              select({ day: date.day, focus: {} })
            }}
            className={dayBox({ chosen, off })}
          >
            <span className="sr-only">{names(date)}</span>{' '}
            <span aria-hidden="true" className="font-medium tabular-nums">
              {date.day}
            </span>
            <span className="min-w-0 wrap-anywhere">{value.label}</span>{' '}
            {value.detail !== undefined && (
              <span className="min-w-0 truncate">{value.detail}</span>
            )}
          </BaseButton>
        </td>
      </Fragment>
    )
  }
  return (
    <>
      <table
        role="grid"
        aria-label={monthName(locale, month)}
        onKeyDown={move}
        className="block w-full"
      >
        <thead className="block">
          <tr className="grid grid-cols-7">
            {weekdayNames(locale, weekStartsOn).map(({ name, text }) => (
              <Fragment key={name}>
                <th
                  aria-label={name}
                  className="py-1 text-caption font-normal text-muted-foreground"
                >
                  {text}
                </th>
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody className="grid gap-1">
          {monthWeeks(month, weekStartsOn).map(
            (week, index) =>
              week.some((date) => date?.month === month.month) && (
                <Fragment key={index}>
                  <tr className="grid grid-cols-7 gap-1">{week.map(cell)}</tr>
                </Fragment>
              ),
          )}
        </tbody>
      </table>
      <output className="block text-body wrap-anywhere">
        {selected && description(names(current), selected)}
      </output>
    </>
  )
}

// Keep navigation mounted as the caller moves between months or edits the draft.
export function CalendarMonth({
  locale,
  month,
  days,
  weekStartsOn,
  previousLabel,
  nextLabel,
  firstYear,
  lastYear,
  onMonthChange,
}: MonthProps) {
  const title = monthName(locale, month)
  function step(key: 'PageUp' | 'PageDown') {
    const date = moveDay(month, key, weekStartsOn)
    if (date && date.year >= firstYear && date.year <= lastYear)
      onMonthChange(date)
  }
  function previous() {
    step('PageUp')
  }
  function next() {
    step('PageDown')
  }
  return (
    <div className="grid min-w-0 gap-2 rounded-md border border-border bg-card p-3">
      <div className="flex items-center gap-2">
        <CalendarNavigation
          title={title}
          previousLabel={previousLabel}
          nextLabel={nextLabel}
          onPrevious={
            month.year === firstYear && month.month === 1 ? undefined : previous
          }
          onNext={
            month.year === lastYear && month.month === 12 ? undefined : next
          }
        />
      </div>
      {days.length > 0 && (
        <Days
          key={title}
          month={month}
          locale={locale}
          days={days}
          weekStartsOn={weekStartsOn}
        />
      )}
    </div>
  )
}
