import {
  TimelineEmptyPart,
  dateFromDayNumber,
  dayNumber,
  type CalendarDate,
} from '@aster/ui'
import { useState } from 'react'
import { barCellRect, barDomId, tickRect } from './bar-parts'
import { itemBarY } from './packing'
import { barRect, hitRegion } from './scale'
import { ScheduleItem, type ScheduleSession } from './schedule-session'
import type { TimelineScheduling } from './types'

export type PressEmpty = (
  row: number,
  id: string,
  day: CalendarDate,
  grab: number,
  pointerId: number,
  x: number,
  y: number,
) => void
export type PickEmpty = (
  row: number,
  id: string,
  day: CalendarDate | undefined,
) => void

type Props = {
  row: number
  id: string
  accessibleName: string
  prefix: string
  active: boolean
  // The day that the open picker belongs to.
  picked: CalendarDate | undefined
  // False while something else is going on in the chart.
  enabled: boolean
  session: ScheduleSession
  scheduling: TimelineScheduling
  rangeStart: CalendarDate
  rangeEnd: CalendarDate
  dayWidth: number
  rowHeight: number
  barHeight: number
  canvasWidth: number
  viewport: HTMLElement | null
  viewportWidth: number
  anchorRef: (node: HTMLElement | null) => void
  press: PressEmpty
  pick: PickEmpty
  movePointer: (
    type: 'move' | 'drop',
    pointerId: number,
    x: number,
    y: number,
  ) => boolean | undefined
  scroll: (delta: number) => boolean
}

// The row of an item without dates. A drag draws its first bar, and a press asks for the
// dates.
export function EmptyRow({
  row,
  id,
  accessibleName,
  prefix,
  active,
  picked,
  enabled,
  session,
  scheduling,
  rangeStart,
  rangeEnd,
  dayWidth,
  rowHeight,
  barHeight,
  canvasWidth,
  viewport,
  viewportWidth,
  anchorRef,
  press,
  pick,
  movePointer,
  scroll,
}: Props) {
  const [pointed, setPointed] = useState<number>()
  const first = dayNumber(rangeStart)
  const last = dayNumber(rangeEnd)
  function dayAt(x: number) {
    return Math.min(last, first + Math.max(0, Math.floor(x / dayWidth)))
  }
  function point(x: number | undefined) {
    setPointed(x === undefined || !enabled ? undefined : dayAt(x))
  }
  function start(x: number, pointerId: number, pageX: number, pageY: number) {
    const day = dayAt(x)
    press(
      row,
      id,
      dateFromDayNumber(day),
      x - (day - first) * dayWidth,
      pointerId,
      pageX,
      pageY,
    )
  }
  function open(x: number | undefined) {
    pick(row, id, x === undefined ? undefined : dateFromDayNumber(dayAt(x)))
  }
  function cancel(pointerId: number) {
    if (session.read().drag?.pointerId === pointerId)
      session.send({ type: 'cancel' })
  }
  function paint({ drag, pointer }: ReturnType<ScheduleSession['read']>) {
    const draft = drag?.draft
    const day =
      picked ??
      (pointed === undefined || !enabled
        ? undefined
        : dateFromDayNumber(pointed))
    const dates = draft ?? (day ? { start: day, end: day } : undefined)
    const rect =
      dates && barRect(dates.start, dates.end, rangeStart, rangeEnd, dayWidth)
    const ghost = rect && hitRegion(rect, canvasWidth)
    const left = pointer?.offset ?? 0
    const right = left + viewportWidth
    const toRight = ghost
      ? ghost.x + ghost.width / 2 > (left + right) / 2
      : false
    return (
      <TimelineEmptyPart
        id={barDomId(prefix, row, id)}
        accessibleName={accessibleName}
        active={active}
        enabled={enabled}
        ghost={
          ghost
            ? {
                ref: barCellRect(
                  ghost.x,
                  itemBarY(rowHeight, barHeight),
                  ghost.width,
                ),
                anchorRef: picked ? anchorRef : undefined,
                draft:
                  drag?.draft && pointer
                    ? {
                        label: scheduling.formatDraft(
                          drag.draft.start,
                          drag.draft.end,
                        ),
                        above: pointer.y > drag.y,
                        right: toRight,
                        ref: tickRect(
                          toRight
                            ? Math.min(0, right - ghost.x - ghost.width)
                            : Math.max(0, left - ghost.x),
                          ghost.width,
                        ),
                      }
                    : undefined,
              }
            : undefined
        }
        onPoint={point}
        onPress={start}
        onOpen={open}
        movePointer={movePointer}
        onCancel={cancel}
      />
    )
  }
  return (
    <ScheduleItem
      session={active ? session : undefined}
      viewport={viewport}
      width={viewportWidth}
      scroll={scroll}
      paint={paint}
    />
  )
}
