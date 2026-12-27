import { useMessages } from '@aster/i18n/work-items'
import {
  Timeline,
  type TimelineBar,
  type TimelineItemRow,
  type TimelineScale,
  type TimelineScheduleChange,
} from '@aster/timeline'
import type { CalendarDate } from '@aster/ui'
import { useState } from 'react'
import { useDateLabels, useDateTexts } from '../dates'
import { fieldOf, kindOf, useDisplayText, useFieldReading } from '../fields'
import { toPerson, useOwnerOf } from '../people'
import type { WorkItem } from '../types'
import { chartScale, itemColor } from '../view-display'
import { currentStatus, type ViewContext, type ViewProps } from '../view-props'
import { monthsLater, periodAt, showsDay } from '../chart-period'
import { ChartToolbar } from './chart-toolbar'
import { useColumns } from './columns'
import { useEditing } from './editing'
import { useGridProps } from './grid-props'
import { scheduleOf } from './schedule'
import { useTicks } from './ticks'
import { useCount } from './use-count'

const defaultWidth = 562

// The months before and after today that each scale can show.
function reach(scale: TimelineScale): readonly [number, number] {
  switch (scale) {
    case 'day':
    case 'week':
      return [-3, 6]
    case 'month':
    case 'two-months':
      return [-12, 18]
    case 'quarter':
    case 'half-year':
    case 'year':
      return [-24, 36]
  }
}

function useBar(context: ViewContext) {
  const { schema, today, display } = context
  const t = useMessages()
  const texts = useDateTexts(today)
  const { editable } = scheduleOf(context)
  const reading = useFieldReading(today, schema.people)
  const textFor = useDisplayText()
  const ownerOf = useOwnerOf(schema)
  const estimated = fieldOf(schema, schema.roles.estimate)
  return (
    item: WorkItem,
    start: CalendarDate,
    due: CalendarDate,
  ): TimelineBar => {
    const { id, title, type } = item
    const person = ownerOf(item)
    const estimate =
      estimated &&
      kindOf(estimated.type).display(item.values.get(estimated.id), reading)
    const status = currentStatus(item, context)
    const [from, to] = [texts.date(start), texts.date(due)]
    const node = status && { label: status.label, hue: status.hue }
    const painted = itemColor(item, context, display.color)
    const field = painted?.field && {
      name: painted.field.name,
      value: painted.value?.label ?? t('gridBlank'),
    }
    const summary = t('timelineLinkSummary', {
      value: schema.kind,
      summary: status?.label ?? t('panelUnknownValue'),
    })
    const detail = {
      typeFieldLabel: t('timelineCardType'),
      nodeFieldLabel: t('gridStatus'),
      ownerLabel: t('timelineCardOwner'),
      owner: person ? toPerson(person) : { name: t('boardUnassigned') },
      estimateLabel: t('timelineCardEstimate'),
      estimate: estimate ? textFor(estimate) : t('gridBlank'),
      scheduleLabel: t('timelineCardSchedule'),
      schedule: texts.range(start, due),
      closeLabel: t('close'),
    }
    const bar = {
      id,
      title,
      type,
      typeLabel: schema.kind,
      typeHue: 'gray' as const,
      start,
      end: due,
      editable: editable(item),
      accessibleName: t('timelineBarName', { title, start: from, end: to }),
      accessibleDescription: field
        ? t('timelineLinkSummary', {
            value: summary,
            summary: t('chartColorValue', field),
          })
        : summary,
      color: painted && { hue: painted.value?.hue, field },
      detail,
    }
    return node ? { ...bar, node } : bar
  }
}

export default function GanttView({ context: props }: ViewProps) {
  const { rows, opened, focusRef, locale, today, calendar, looks } = props
  const { period } = looks
  const scale = chartScale(props.display)
  const t = useMessages()
  const columns = useColumns(props)
  const shared = useGridProps(props)
  const editing = useEditing(props)
  const dates = useDateLabels(locale)
  const texts = useDateTexts(today)
  const ticks = useTicks(texts)
  const formatCount = useCount()
  const bar = useBar(props)
  const [width, setWidth] = useState(defaultWidth)
  const [before, after] = reach(scale)
  const first = { ...today, day: 1 }
  const schedule = scheduleOf(props)
  const index = opened === undefined ? undefined : rows.locate(opened)
  const pane = t('gridItemsTitle')
  function showToday() {
    if (period) looks.change({ period: periodAt(period, today) })
  }
  function row(at: number): TimelineItemRow | undefined {
    const found = rows.row(at)
    if (!found) return undefined
    const { id } = found
    if (found.kind === 'group') return { kind: 'group', id, label: found.label }
    const { title } = found.row
    const days = schedule.days(found.row)
    const item = { kind: 'item' as const, id, label: title }
    switch (days) {
      case 'impossible':
        return item
      case 'none':
        return schedule.editable(found.row)
          ? {
              ...item,
              unscheduled: { accessibleName: t('timelineNoDates', { title }) },
            }
          : item
      default:
        return { ...item, bar: bar(found.row, days.start, days.end) }
    }
  }
  function move({ barId, start, end }: TimelineScheduleChange) {
    schedule.save(barId, start, end)
  }
  return (
    <Timeline
      fill
      startAtToday
      rowKind="item"
      mode="split"
      label={t('timelinePlanTitle')}
      toolbar={<ChartToolbar context={props} scale={scale} />}
      scale={scale}
      rangeId={period ? undefined : 'all'}
      rangeStart={period?.start ?? monthsLater(first, before)}
      rangeEnd={period?.end ?? monthsLater(first, after)}
      today={today}
      calendar={calendar}
      rowCount={rows.rowCount}
      resultKey={rows.key}
      layoutRevision={rows.revision}
      onRangeChange={rows.onRangeChange}
      getRow={row}
      onOpen={props.onOpen}
      opened={
        opened === undefined || index === undefined
          ? undefined
          : { id: opened, index }
      }
      focusRef={focusRef}
      formatUpperTick={ticks.upper}
      formatLowerTick={ticks.lower}
      formatCount={formatCount}
      formatClusterTitle={(count) => t('timelineClusterTitle', { count })}
      todayLabel={t('timelineToday')}
      onShowToday={period && !showsDay(period, today) ? showToday : undefined}
      emptyText={t(rows.rowCount === 0 ? 'itemsNone' : 'timelineEmpty')}
      grid={{
        ...shared,
        ...editing,
        columns: columns.plan,
        onColumnResize: columns.resize,
        dates,
      }}
      scheduling={{
        onChange: move,
        onApply: () => undefined,
        onCancel: () => undefined,
        formatDraft: (start, end) => texts.range(start, end),
        dates,
        labels: {
          editDatesLabel: t('timelineEditDates'),
          changesLabel: t('timelineChanges'),
          closeLabel: t('close'),
          regionLabel: t('timelineScheduleChanges'),
          applyLabel: t('timelineApply'),
          cancelLabel: t('timelineCancel'),
        },
      }}
      split={{
        width,
        min: 180,
        max: 720,
        defaultWidth,
        onWidthChange: setWidth,
        resizeLabel: t('timelineSplitResize', { pane }),
        menuLabel: t('timelineSplitMenu'),
        narrowLabel: t('timelineSplitNarrow'),
        widenLabel: t('timelineSplitWiden'),
        resetLabel: t('timelineSplitReset'),
        collapseLabel: t('timelineSplitCollapse', { pane }),
        restoreLabel: t('timelineSplitRestore', { pane }),
      }}
    />
  )
}
