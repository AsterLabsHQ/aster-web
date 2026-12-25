import { useObservedRef, useRect } from '@aster/grid'
import {
  CalendarBar,
  CalendarDay,
  CalendarDayList,
  CalendarFrame,
  CalendarWeek,
  calendarColumns,
  calendarLines,
  compareDates,
  formatCalendarDate,
  moveDay,
  useCalendarList,
  type CalendarColumn,
  type CalendarDate,
} from '@aster/ui'
import {
  useEffect,
  useEffectEvent,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { draftOf, type Drag } from './dragging'
import type { CalendarItem, CalendarProps } from './types'
import {
  covers,
  draftBar,
  linesIn,
  onDay,
  packWeek,
  placeOf,
  stepDay,
  weeksOf,
  type Week,
  type WeekBar,
} from './weeks'

function same(one: CalendarDate, other: CalendarDate) {
  return compareDates(one, other) === 0
}

export function Calendar({
  label,
  weekStartsOn,
  today,
  calendar,
  labels,
  scale,
  day,
  onDayChange,
  items,
  loading = false,
  onRangeChange,
  opened,
  onOpen,
  onReschedule,
  onCreate,
  toolbar,
  focusRef,
}: CalendarProps) {
  const { node: body, attach: attachBody } = useObservedRef()
  const { node: line, attach: attachLine } = useObservedRef<HTMLDivElement>()
  const { node: numbers, attach: attachNumbers } =
    useObservedRef<HTMLDivElement>()
  const list = useCalendarList<CalendarDate>()
  const [drag, setDrag] = useState<Drag>()
  const [focusRequest, setFocusRequest] = useState<object>()
  const weeks = weeksOf(day, scale, weekStartsOn)
  const lines = linesIn(
    useRect(body).height / weeks.length,
    useRect(numbers).height,
    useRect(line).height,
  )
  // The bar was pressed and is no click any more.
  const dragging = drag !== undefined && drag.phase !== 'pressed'
  const draft = drag && draftOf(drag)
  const planned: CalendarItem | undefined =
    drag && draft ? { ...drag.item, ...draft } : undefined

  const first = weeks[0]?.[0] ?? day
  const last = weeks.at(-1)?.at(-1) ?? day
  const reportRange = useEffectEvent(() => {
    onRangeChange(first, last)
  })
  const range = formatCalendarDate(first) + ':' + formatCalendarDate(last)
  useEffect(() => {
    reportRange()
  }, [range])

  function go(next: CalendarDate, focus: boolean) {
    setFocusRequest(focus ? {} : undefined)
    onDayChange(next)
  }
  function step(direction: -1 | 1) {
    go(stepDay(day, scale, weekStartsOn, direction), false)
  }
  function key(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && drag?.phase === 'moving') {
      event.preventDefault()
      setDrag({ ...drag, phase: 'given-up' })
      return
    }
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const back = event.key === 'PageUp'
    const next =
      scale === 'week' && !event.shiftKey && (back || event.key === 'PageDown')
        ? stepDay(day, scale, weekStartsOn, back ? -1 : 1)
        : moveDay(day, event.key, weekStartsOn, event.shiftKey)
    if (!next) return
    event.preventDefault()
    go(next, true)
  }
  // Two moves can come before the page shows the first one, so each goes on from the last state.
  function over(date: CalendarDate, { buttons }: PointerEvent<HTMLElement>) {
    setDrag((now) => {
      // The button went up outside of the calendar.
      if (!now || buttons === 0) return undefined
      if (now.phase === 'given-up' || (now.at && same(now.at, date))) return now
      return { ...now, at: date, phase: 'moving' }
    })
  }
  // The day under the pointer counts, also when no move told of it.
  function drop(date: CalendarDate) {
    setDrag(undefined)
    if (!drag) return
    const dates = draftOf({ ...drag, at: date })
    if (dates) onReschedule?.(drag.item.id, dates.start, dates.end)
  }
  // The days tell where the pointer is, so no bar may lie above them. The taken one still waits for a click.
  function lets(item: CalendarItem) {
    return drag !== undefined && (dragging || item.id !== drag.item.id)
  }
  function lookOf(item: CalendarItem) {
    if (item === planned) return 'draft'
    if (drag && draft && item.id === drag.item.id) return 'old'
    if (item.pending === true) return 'pending'
    return item.id === opened ? 'opened' : 'plain'
  }
  // Nothing new starts while something is dragged.
  function adding(date: CalendarDate, name: string) {
    if (!onCreate || dragging) return undefined
    return {
      label: labels.add(name),
      onPress: (opener: HTMLElement) => {
        onCreate(date, opener)
      },
    }
  }
  function lookOfDay(date: CalendarDate) {
    if (same(date, today)) return 'today'
    return scale === 'month' && date.month !== day.month ? 'muted' : 'plain'
  }
  function groundOf(date: CalendarDate) {
    if (drag?.phase === 'moving' && drag.at && same(drag.at, date))
      return 'target'
    return calendar.isNonWorking(date) ? 'off' : 'plain'
  }
  function renderBar(week: Week, bar: WeekBar) {
    const { item, fromBefore, goesOn } = bar
    const place = placeOf(bar)
    if (!place) return null
    const { start, end, status } = item
    const name = labels.join(item.title, labels.dates(start, end))
    return (
      <CalendarBar
        key={item.id}
        column={place.column}
        span={place.span}
        line={place.line}
        begins={!fromBefore}
        ends={!goesOn}
        look={lookOf(item)}
        through={lets(item)}
        movable={
          onReschedule !== undefined && item.editable && item.pending !== true
        }
        title={item.title}
        name={status ? labels.join(name, status.label) : name}
        type={item.type}
        status={status?.hue}
        onPress={() => {
          setDrag(undefined)
          onOpen(item.id)
        }}
        onTake={(part, column) => {
          const from = week.at(column)
          if (from) setDrag({ item, part, from, phase: 'pressed' })
        }}
        onDrag={() => {
          setDrag((now) => now && { ...now, phase: 'moving' })
        }}
      />
    )
  }
  function renderWeek(week: Week) {
    const packed = packWeek(items, week, lines)
    const { bars, hidden } = packed
    const moved = planned && draftBar(planned, week, packed, lines)
    function renderDay(column: CalendarColumn) {
      const date = week.at(column)
      if (!date) return null
      const active = same(date, day)
      // The place of a dragged item may need the line of the count.
      const taken = moved?.line === lines - 1 && covers(moved, column)
      const left = taken ? 0 : (hidden.at(column) ?? 0)
      const line = calendarLines.at(lines - 1)
      const name = labels.dayName(date)
      const count = items.filter((item) => onDay(item, date)).length
      return (
        <CalendarDay
          key={column}
          column={column}
          number={labels.dayNumber(date)}
          name={labels.join(name, labels.itemCount(count))}
          look={lookOfDay(date)}
          ground={groundOf(date)}
          handle={list}
          payload={date}
          focusRequest={active ? focusRequest : undefined}
          focusRef={active ? focusRef : undefined}
          tabbable={active}
          more={
            left > 0 && line !== undefined
              ? { line, text: labels.more(left) }
              : undefined
          }
          onOver={(event) => {
            over(date, event)
          }}
          onDrop={() => {
            drop(date)
          }}
          add={adding(date, name)}
        >
          {bars
            .filter((bar) => bar.column === column)
            .map((bar) => renderBar(week, bar))}
          {moved?.column === column && renderBar(week, moved)}
        </CalendarDay>
      )
    }
    return (
      <CalendarWeek key={formatCalendarDate(week.at(0) ?? day)}>
        {calendarColumns.map(renderDay)}
      </CalendarWeek>
    )
  }
  return (
    <>
      <CalendarFrame
        label={label}
        title={labels.month(day)}
        previousLabel={labels.previous}
        nextLabel={labels.next}
        todayLabel={labels.today}
        busyLabel={loading ? labels.loading : undefined}
        toolbar={toolbar}
        weekdays={labels.weekdays}
        bodyRef={attachBody}
        lineRef={attachLine}
        numberRef={attachNumbers}
        onPrevious={() => {
          step(-1)
        }}
        onNext={() => {
          step(1)
        }}
        onToday={() => {
          go(today, false)
        }}
        onKeyDown={key}
      >
        {weeks.map(renderWeek)}
      </CalendarFrame>
      <CalendarDayList
        handle={list}
        title={labels.dayName}
        emptyText={labels.emptyDay}
        items={(date) =>
          items
            .filter((item) => onDay(item, date))
            .map(({ id, title, type, start, end, status }) => ({
              id,
              title,
              type,
              status,
              dates: labels.dates(start, end),
            }))
        }
        add={
          onCreate && {
            label: labels.addHere,
            onPress: onCreate,
          }
        }
        onOpen={onOpen}
      />
    </>
  )
}
