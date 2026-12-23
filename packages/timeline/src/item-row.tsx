import type { WindowAxis, WindowOffsets } from '@aster/grid'
import {
  TimelineBarPart,
  TimelineOldBar,
  TimelineRowPlaceholder,
  formatCalendarDate,
  type CalendarDate,
  type WorkCalendar,
} from '@aster/ui'
import { memo } from 'react'
import {
  barCellRect,
  barDomId,
  isRectInSpan,
  itemCardPayload,
  resolveBarTier,
  RowCells,
  tickRect,
  todayPositionRef,
  triggerDomId,
  type Span,
} from './bar-parts'
import {
  clipBarsForLayout,
  computeBarGeometry,
  shownBar,
  type LayoutBar,
  type Preview,
} from './bar-layout'
import { EmptyRow, type PickEmpty, type PressEmpty } from './empty-row'
import { itemBarY } from './packing'
import { hitRegion } from './scale'
import { scheduleZones } from './schedule'
import { ScheduleItem, type ScheduleSession } from './schedule-session'
import { LinkItem, type LinkRole, type useLinkSession } from './link-session'
import { linkActions } from './link-actions'
import type {
  TimelineBar,
  TimelineScheduleChange,
  TimelineLinkChange,
  TimelineScheduling,
  TimelineItemRow,
  TimelineRow,
  TimelineItemProps,
} from './types'

type StartPicker = (
  row: number,
  bar: TimelineBar,
  focusVisible: boolean,
) => void
type Submit = (change: TimelineLinkChange, focusVisible: boolean) => void

export function detailFor(
  row: number,
  bar: TimelineBar,
  scheduling: TimelineScheduling | undefined,
  resultKey: string,
  startPicker: StartPicker,
  submit: Submit,
) {
  function open(focusVisible: boolean) {
    startPicker(row, bar, focusVisible)
  }
  if (!scheduling || scheduling.proposal) return itemCardPayload(bar)
  const detail =
    bar.editable === true
      ? itemCardPayload(bar, scheduling.labels.editDatesLabel, open)
      : itemCardPayload(bar)
  return scheduling.links
    ? {
        ...detail,
        linkActions: linkActions(bar, scheduling.links, resultKey, submit),
      }
    : detail
}

type Props = {
  opened: boolean
  size: TimelineRow['kind']
  index: number
  active: boolean
  start: number
  row: TimelineItemRow | undefined
  prefix: string
  measureElement: WindowAxis['measureElement'] | undefined
  activeId: string | undefined
  describedById: string | undefined
  visibleSpan: Span
  formatCount: TimelineItemProps<never>['formatCount']
  selectBar: (index: number, bar: LayoutBar) => void
  openItem: ((id: string) => void) | undefined
  barColor: TimelineItemProps<never>['barColor']
  rangeStart: CalendarDate
  rangeEnd: CalendarDate
  dayWidth: number
  rowHeight: number
  barHeight: number
  canvasWidth: number
  diamondSize: number
  rangeKey: string
  resultKey: string
  session: ScheduleSession
  scheduling: TimelineScheduling | undefined
  picker: boolean
  // The day of the open picker, in the row of an item without dates.
  picked: CalendarDate | undefined
  pressEmpty: PressEmpty
  pickEmpty: PickEmpty
  calendar: WorkCalendar
  proposed: Preview['proposed']
  viewport: HTMLElement | null
  horizontalViewportWidth: number
  offsets: WindowOffsets
  anchorRef: (node: HTMLElement | null) => void
  linkSession: ReturnType<typeof useLinkSession>['session']
  press: ReturnType<typeof useLinkSession>['press']
  linkHandle: ReturnType<typeof useLinkSession>['handle']
  startPicker: StartPicker
  submit: Submit
  movePointer: (
    type: 'move' | 'drop',
    pointerId: number,
    x: number,
    y: number,
  ) => boolean | undefined
  scrollDraft: (delta: number) => boolean
}
export const ItemRow = memo(function ItemRow({
  index,
  opened,
  active,
  start,
  row,
  prefix,
  measureElement,
  activeId,
  describedById,
  visibleSpan,
  formatCount,
  selectBar,
  openItem,
  barColor,
  rangeStart,
  rangeEnd,
  dayWidth,
  rowHeight,
  barHeight,
  canvasWidth,
  diamondSize,
  rangeKey,
  resultKey,
  session,
  scheduling,
  picker,
  picked,
  pressEmpty,
  pickEmpty,
  calendar,
  proposed,
  viewport,
  horizontalViewportWidth,
  offsets,
  anchorRef,
  linkSession,
  press,
  linkHandle,
  size,
  startPicker,
  submit,
  movePointer,
  scrollDraft,
}: Props) {
  const proposal = scheduling?.proposal
  const links = !proposal && !picker ? scheduling?.links : undefined
  function renderItemBar(index: number, bar: TimelineBar, active: boolean) {
    function render(snapshot: ReturnType<ScheduleSession['read']>) {
      function paint(role: LinkRole) {
        return paintItemBar(index, bar, active, snapshot, role)
      }
      return scheduling?.links ? (
        <LinkItem row={index} session={linkSession} paint={paint} />
      ) : (
        paint(undefined)
      )
    }
    if (!scheduling) return paintItemBar(index, bar, active)
    return (
      <ScheduleItem
        session={active && activeId === bar.id ? session : undefined}
        viewport={viewport}
        width={horizontalViewportWidth}
        scroll={scrollDraft}
        paint={render}
      />
    )
  }
  function paintItemBar(
    index: number,
    bar: TimelineBar,
    isActiveRow: boolean,
    snapshot?: ReturnType<ScheduleSession['read']>,
    linkRole?: LinkRole,
  ) {
    const draft = snapshot?.drag?.draft
    const barActive = isActiveRow && activeId === bar.id
    const displayed = shownBar(bar, proposed, draft)
    const paint = computeBarGeometry(displayed, rangeStart, rangeEnd, dayWidth)
    const hit =
      paint !== null ? hitRegion(paint, Math.max(canvasWidth, 1)) : null
    const barVisible =
      hit !== null &&
      visibleSpan !== null &&
      isRectInSpan(hit, visibleSpan, barActive)
    function open() {
      if (row) openItem?.(row.id)
    }
    function activateItemBar() {
      const clipped = clipBarsForLayout([displayed], rangeStart, rangeEnd).at(0)
      if (clipped !== undefined) selectBar(index, clipped)
    }
    const tier = resolveBarTier(paint?.width, barHeight, bar)
    const isMilestone = bar.milestone === true
    const needsInnerPaint = isMilestone || tier === 'mark-only'
    const cellX =
      paint !== null && hit !== null ? (needsInnerPaint ? hit.x : paint.x) : 0
    const cellWidth =
      paint !== null && hit !== null
        ? needsInnerPaint
          ? hit.width
          : paint.width
        : 1

    const old =
      draft || proposed.has(bar.id)
        ? computeBarGeometry(bar, rangeStart, rangeEnd, dayWidth)
        : null
    const outline = old && (
      <TimelineOldBar
        milestone={isMilestone}
        ref={barCellRect(old.x, itemBarY(rowHeight, barHeight), old.width)}
      />
    )
    if (paint === null || !barVisible)
      return outline ?? <TimelineRowPlaceholder />
    const left = snapshot?.pointer?.offset ?? 0
    const right = left + horizontalViewportWidth
    const draftRight = cellX + cellWidth / 2 > (left + right) / 2
    const labelOffset = draftRight
      ? Math.min(0, right - cellX - cellWidth)
      : Math.max(0, left - cellX)
    function startLink(pointerId: number, x: number, y: number) {
      press({ bar, row: index }, pointerId, x, y)
    }
    function proposalPosition() {
      return proposed.has(bar.id) ? [cellX, cellWidth].join('|') : undefined
    }
    function motionScope() {
      if (!scheduling) return undefined
      return [
        resultKey,
        bar.id,
        rangeKey,
        dayWidth,
        rowHeight,
        barHeight,
        formatCalendarDate(bar.start),
        formatCalendarDate(bar.end),
      ].join('|')
    }
    function interactions(width: number) {
      if (!scheduling || proposal || picker || bar.editable !== true)
        return undefined
      function press(
        part: TimelineScheduleChange['part'],
        pointerId: number,
        x: number,
        y: number,
      ) {
        if (linkSession.read()) return
        session.send({
          type: 'press',
          bar,
          row: index,
          resultKey,
          part,
          pointerId,
          x,
          y,
          offset: offsets.getSnapshot(),
        })
      }
      function cancel(id: number) {
        if (session.read().drag?.pointerId === id)
          session.send({ type: 'cancel' })
      }
      return {
        ...scheduleZones(bar, width, calendar, rangeStart, rangeEnd),
        press,
        movePointer,
        cancel,
      }
    }
    return (
      <>
        {outline}
        <TimelineBarPart
          anchorRef={barActive && scheduling ? anchorRef : undefined}
          linkRole={linkRole}
          linkHandle={
            links && bar.editable === true && !draft ? linkHandle : undefined
          }
          linkStart={startLink}
          linkRef={todayPositionRef(
            paint.center -
              cellX +
              (isMilestone ? diamondSize * Math.SQRT1_2 : paint.width / 2),
          )}
          schedule={interactions(paint.width)}
          proposalPosition={proposalPosition()}
          draftRight={draftRight}
          labelRef={draft ? tickRect(labelOffset, cellWidth) : undefined}
          draftAbove={
            snapshot?.pointer && snapshot.drag
              ? snapshot.pointer.y > snapshot.drag.y
              : false
          }
          motionScope={motionScope()}
          draftLabel={
            draft && scheduling
              ? scheduling.formatDraft(draft.start, draft.end)
              : undefined
          }
          ref={barCellRect(cellX, itemBarY(rowHeight, barHeight), cellWidth)}
          paintRef={
            needsInnerPaint ? tickRect(paint.x - cellX, paint.width) : undefined
          }
          id={barDomId(prefix, index, bar.id)}
          triggerId={triggerDomId(prefix, index, bar.id)}
          colIndex={1}
          accessibleName={bar.accessibleName}
          describedById={barActive ? describedById : undefined}
          title={bar.title}
          type={bar.type}
          typeLabel={bar.typeLabel}
          typeHue={bar.typeHue}
          nodeLabel={bar.node?.label}
          nodeHue={bar.node?.hue}
          fill={barColor === 'status' ? bar.node?.hue : undefined}
          trailingCount={bar.trailingCount}
          formatCount={formatCount}
          tier={tier}
          critical={bar.critical}
          barId={bar.id}
          milestone={isMilestone}
          dimmed={bar.dimmed === true}
          active={barActive}
          detail={detailFor(
            index,
            bar,
            scheduling,
            resultKey,
            startPicker,
            submit,
          )}
          onActivate={activateItemBar}
          onOpen={openItem && open}
        />
      </>
    )
  }
  function renderEmpty(id: string, accessibleName: string) {
    if (!scheduling) return undefined
    return (
      <EmptyRow
        row={index}
        id={id}
        accessibleName={accessibleName}
        prefix={prefix}
        active={active}
        picked={picked}
        enabled={!proposal && !picker}
        session={session}
        scheduling={scheduling}
        rangeStart={rangeStart}
        rangeEnd={rangeEnd}
        dayWidth={dayWidth}
        rowHeight={rowHeight}
        barHeight={barHeight}
        canvasWidth={canvasWidth}
        viewport={viewport}
        viewportWidth={horizontalViewportWidth}
        anchorRef={anchorRef}
        press={pressEmpty}
        pick={pickEmpty}
        movePointer={movePointer}
        scroll={scrollDraft}
      />
    )
  }
  return (
    <RowCells
      opened={opened}
      start={start}
      height={undefined}
      index={index}
      size={size}
      active={active}
      busy={!row}
      label={row?.label}
      measureElement={measureElement}
    >
      {row?.kind === 'item' && row.bar
        ? renderItemBar(index, row.bar, active)
        : row?.kind === 'item' && row.unscheduled
          ? renderEmpty(row.id, row.unscheduled.accessibleName)
          : undefined}
    </RowCells>
  )
})
