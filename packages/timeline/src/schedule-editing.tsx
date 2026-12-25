import { useObservedRef } from '@aster/grid'
import {
  dateFromDayNumber,
  dayNumber,
  type CalendarDate,
  type useTimelineCard,
  type useTimelineFocus,
} from '@aster/ui'
import { useEffectEvent, useLayoutEffect, useState } from 'react'
import { clipBarsForLayout, type LayoutBar } from './bar-layout'
import type { Days } from './days'
import type { PickEmpty, PressEmpty } from './empty-row'
import { SchedulePicker } from './schedule-picker'
import type { ScheduleSession } from './schedule-session'
import type {
  TimelineBar,
  TimelineLinkChange,
  TimelineProps,
  TimelineRow,
} from './types'

type Picker = {
  readonly id: string
  readonly result: string
  readonly focusVisible: boolean
  // For the first dates of an item: the day it stands at, and whether a person pressed it.
  readonly empty?: { readonly day: CalendarDate; readonly pressed: boolean }
}

// Changes the dates of the active item: a drag, or a picker beside its bar.
export function useScheduleEditing({
  chart: { scheduling, calendar, today, rangeStart, rangeEnd, resultKey },
  session,
  days: { axis, dayWidth, canvasWidth, viewportWidth, todayX },
  source,
  bar: activeBar,
  shown,
  card,
  pane,
  onRow,
  onBar,
  onReveal,
}: {
  readonly chart: Pick<
    TimelineProps,
    | 'scheduling'
    | 'calendar'
    | 'today'
    | 'rangeStart'
    | 'rangeEnd'
    | 'resultKey'
  >
  readonly session: ScheduleSession
  readonly days: Days
  // The active row and its bar.
  readonly source: TimelineRow | undefined
  readonly bar: TimelineBar | undefined
  readonly shown: boolean
  readonly card: ReturnType<typeof useTimelineCard>
  readonly pane: ReturnType<typeof useTimelineFocus>
  readonly onRow: (row: number, reveal: boolean) => void
  readonly onBar: (row: number, bar: LayoutBar) => void
  // Brings the active item back into view.
  readonly onReveal: () => void
}) {
  const proposal = scheduling?.proposal
  const [picker, setPicker] = useState<Picker>()
  const [restoreFocus, setRestoreFocus] = useState<{ focusVisible: boolean }>()
  const focusAfterClose = useEffectEvent((focusVisible: boolean) => {
    pane.focus(focusVisible)
  })
  useLayoutEffect(() => {
    if (restoreFocus !== undefined) focusAfterClose(restoreFocus.focusVisible)
  }, [restoreFocus])
  const anchor = useObservedRef()
  // The active item without dates, while a person can give it some.
  const emptyId =
    scheduling && source?.kind === 'item' && !source.bar && source.unscheduled
      ? source.id
      : undefined
  const editableId =
    !shown || !scheduling || proposal
      ? undefined
      : activeBar?.editable === true
        ? activeBar.id
        : emptyId
  // An item can get its dates from somebody else meanwhile.
  function stillEditable(id: string, result: string, empty: boolean) {
    return (
      id === editableId &&
      result === resultKey &&
      empty === (emptyId !== undefined)
    )
  }
  if (
    picker &&
    !stillEditable(picker.id, picker.result, picker.empty !== undefined)
  )
    setPicker(undefined)
  useLayoutEffect(() => {
    const { drag } = session.read()
    if (
      drag &&
      !stillEditable(drag.bar.id, drag.resultKey, drag.grab !== undefined)
    )
      session.send({ type: 'cancel' })
  })
  // Today, or the middle of what is visible.
  function middleDay() {
    const from = axis.offsets.getSnapshot()
    if (todayX !== null && todayX >= from && todayX <= from + viewportWidth)
      return today
    const passed = Math.floor((from + viewportWidth / 2) / dayWidth)
    return dateFromDayNumber(
      Math.min(dayNumber(rangeEnd), dayNumber(rangeStart) + passed),
    )
  }
  function pressEmpty(
    ...[row, id, day, grab, pointerId, x, y]: Parameters<PressEmpty>
  ) {
    if (!scheduling || proposal) return
    card.closeWithoutRestore()
    onRow(row, false)
    session.send({
      type: 'press',
      bar: { id, start: day, end: day },
      grab,
      part: 'bar',
      row,
      resultKey,
      pointerId,
      x,
      y,
      offset: axis.offsets.getSnapshot(),
    })
  }
  function pickEmpty(...[row, id, day]: Parameters<PickEmpty>) {
    if (!scheduling || proposal) return
    const pressed = day !== undefined
    card.closeWithoutRestore()
    // A pressed row is in view. The active one can have left it.
    onRow(row, !pressed)
    setRestoreFocus(undefined)
    setPicker({
      id,
      result: resultKey,
      focusVisible: !pressed,
      empty: { day: day ?? middleDay(), pressed },
    })
  }
  function pick(row: number, bar: TimelineBar, focusVisible: boolean) {
    if (!scheduling || proposal || bar.editable !== true) return
    const [clipped] = clipBarsForLayout([bar], rangeStart, rangeEnd)
    if (!clipped) return
    card.closeWithoutRestore()
    onBar(row, clipped)
    setRestoreFocus(undefined)
    setPicker({ id: bar.id, result: resultKey, focusVisible })
  }
  function submit(change: TimelineLinkChange, focusVisible: boolean) {
    card.closeWithoutRestore()
    setRestoreFocus({ focusVisible })
    scheduling?.links?.onChange(change)
  }
  function movePointer(
    type: 'move' | 'drop',
    pointerId: number,
    x: number,
    y: number,
    offset?: number,
  ) {
    const { drag } = session.read()
    if (!drag || drag.pointerId !== pointerId) return
    const change = session.send({
      type,
      pointerId,
      x,
      y,
      offset: offset ?? axis.offsets.getSnapshot(),
      dayWidth,
      calendar,
      rangeStart,
      rangeEnd,
    })
    if (!drag.draft && session.read().drag?.draft) {
      card.close()
      pane.focus(false)
    }
    if (change) scheduling?.onChange(change)
    return !!(drag.draft ?? session.read().drag?.draft ?? change)
  }
  function scrollDraft(delta: number) {
    const { drag, pointer } = session.read()
    if (!drag?.draft || !pointer) return false
    const offset = axis.offsets.getSnapshot()
    const next = Math.max(
      0,
      Math.min(canvasWidth - viewportWidth, offset + Math.round(delta)),
    )
    if (next === offset) return false
    axis.axis.scrollToOffset(next)
    movePointer('move', pointer.pointerId, pointer.x, pointer.y, next)
    return true
  }
  function renderPicker() {
    if (!picker || !anchor.node || !scheduling) return null
    const { focusVisible, id, empty } = picker
    const bar = empty ? { id } : activeBar
    if (!bar) return null
    function close(restore: boolean) {
      setPicker(undefined)
      if (restore) setRestoreFocus({ focusVisible })
    }
    return (
      <SchedulePicker
        bar={bar}
        pressed={empty?.pressed === true ? empty.day : undefined}
        anchor={anchor.node}
        scheduling={scheduling}
        today={today}
        calendar={calendar}
        onClose={close}
        onReveal={onReveal}
      />
    )
  }
  return {
    anchor,
    emptyId,
    editableId,
    picking: picker !== undefined,
    pickedDay: picker?.empty?.day,
    pressEmpty,
    pickEmpty,
    pick,
    submit,
    movePointer,
    scrollDraft,
    renderPicker,
  }
}
