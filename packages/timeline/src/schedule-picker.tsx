import {
  DateRangePicker,
  type DateRangePickerProps,
  formatCalendarDate,
  type CalendarDate,
  type WorkCalendar,
} from '@aster/ui'
import { useState } from 'react'
import { schedulePicker } from './schedule'
import type { TimelineBar, TimelineScheduling } from './types'

export function SchedulePicker({
  bar: current,
  anchor,
  scheduling,
  today,
  calendar,
  onClose,
  onReveal,
}: {
  bar: TimelineBar
  anchor: HTMLElement
  scheduling: TimelineScheduling
  today: CalendarDate
  calendar: WorkCalendar
  onClose: (restoreFocus: boolean) => void
  onReveal: () => void
}) {
  const { dates } = scheduling
  // A change by somebody else is no edit of this person.
  const [bar] = useState(current)
  const [start, setStart] = useState(formatCalendarDate(bar.start))
  const [end, setEnd] = useState(
    bar.milestone === true ? '' : formatCalendarDate(bar.end),
  )
  const draft = schedulePicker(bar, start, end, dates.labels)

  function finish(value: typeof draft, restoreFocus: boolean) {
    if (value.error !== undefined) return
    onClose(restoreFocus)
    if (value.change) scheduling.onChange(value.change)
  }

  function change(a: string, b: string, commit: boolean) {
    setStart(a)
    setEnd(b)
    if (commit) finish(schedulePicker(bar, a, b, dates.labels), true)
  }

  function exit(reason: Parameters<DateRangePickerProps['onExit']>[0]) {
    if (reason === 'escape') onClose(true)
    // Leaving drops dates that cannot be saved.
    else if (reason === 'outside' && draft.error !== undefined) onClose(false)
    else finish(draft, reason !== 'outside')
  }

  return (
    <DateRangePicker
      inChart
      single={bar.milestone}
      anchor={anchor}
      label={scheduling.labels.editDatesLabel}
      locale={dates.locale}
      weekStartsOn={dates.weekStartsOn}
      labels={dates.labels}
      today={today}
      calendar={calendar}
      startText={start}
      endText={end}
      allowClear={false}
      error={draft.error}
      onReveal={onReveal}
      onChange={change}
      onExit={exit}
    />
  )
}
