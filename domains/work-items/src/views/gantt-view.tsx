import { useMessages } from '@aster/i18n'
import {
  Timeline,
  type TimelineBar,
  type TimelineItemRow,
  type TimelineScale,
  type TimelineScheduleChange,
} from '@aster/timeline'
import { compareDates, Select, type CalendarDate } from '@aster/ui'
import { useState } from 'react'
import { useDateLabels, useDateTexts } from '../dates'
import { fieldOf, useFieldTexts } from '../field-kinds'
import { toPerson, useOwnerOf } from '../people'
import type { WorkItem } from '../types'
import { useTypeLabel } from '../type-label'
import { datesOf, datesValue, textOf } from '../values'
import type { ViewContext, ViewProps } from '../view-props'
import { useColumns } from './columns'
import { useEditing } from './editing'
import { useCount, useGridProps } from './grid-props'
import { useTicks } from './ticks'

const defaultWidth = 562
const scales = ['day', 'week', 'month', 'quarter'] as const

function month({ year, month }: CalendarDate, offset: number): CalendarDate {
  const index = year * 12 + month - 1 + offset
  return { year: Math.floor(index / 12), month: (index % 12) + 1, day: 1 }
}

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

function useBar({ schema, today, saves }: ViewContext) {
  const t = useMessages()
  const texts = useDateTexts(today)
  const typeLabel = useTypeLabel()
  const schedule = fieldOf(schema, schema.roles.schedule)
  const editable = schedule !== undefined && schedule.readOnly !== true
  const { amount } = useFieldTexts()
  const ownerOf = useOwnerOf(schema)
  const estimated = fieldOf(schema, schema.roles.estimate)
  return (
    item: WorkItem,
    start: CalendarDate,
    due: CalendarDate,
  ): TimelineBar => {
    const { id, title, type } = item
    const person = ownerOf(item)
    const estimate = textOf(item, estimated?.id)
    const status = schema.statuses.find(({ id }) => id === item.status)
    const [from, to] = [texts.date(start), texts.date(due)]
    const label = typeLabel(type)
    const node = status && { label: status.label, hue: status.hue }
    const description = t('timelineLinkSummary', {
      value: label,
      summary: status?.label ?? t('panelUnknownValue'),
    })
    const detail = {
      typeFieldLabel: t('timelineCardType'),
      nodeFieldLabel: t('gridStatus'),
      ownerLabel: t('timelineCardOwner'),
      owner: person ? toPerson(person) : { name: t('boardUnassigned') },
      estimateLabel: t('timelineCardEstimate'),
      estimate:
        estimated === undefined || estimate === ''
          ? t('gridBlank')
          : amount(estimated.type, estimate),
      scheduleLabel: t('timelineCardSchedule'),
      schedule: texts.range(start, due),
      predecessorsLabel: t('timelinePredecessors'),
      predecessors: [],
      successorsLabel: t('timelineSuccessors'),
      successors: [],
      noLinksText: t('timelineNoDependencies'),
      closeLabel: t('close'),
    }
    const bar = {
      id,
      title,
      type,
      typeLabel: label,
      typeHue: 'gray' as const,
      start,
      end: due,
      editable: editable && saves.state(id, schedule.id) !== 'pending',
      accessibleName: t('timelineBarName', { title, start: from, end: to }),
      accessibleDescription: description,
      detail,
    }
    return node ? { ...bar, node } : bar
  }
}

export default function GanttView({ context: props }: ViewProps) {
  const { rows, opened, focusRef, locale, today, calendar, scale } = props
  const t = useMessages()
  const columns = useColumns(props)
  const shared = useGridProps(props)
  const editing = useEditing(props)
  const dates = useDateLabels(locale)
  const texts = useDateTexts(today)
  const ticks = useTicks(texts)
  const bar = useBar(props)
  const [width, setWidth] = useState(defaultWidth)
  const [before, after] = reach(scale)
  const { schedule } = props.schema.roles
  const index = opened === undefined ? undefined : rows.locate(opened)
  const pane = t('gridItemsTitle')
  const names = {
    day: t('timelineScaleDay'),
    week: t('timelineScaleWeek'),
    month: t('timelineScaleMonth'),
    quarter: t('timelineScaleQuarter'),
  }
  function row(at: number): TimelineItemRow | undefined {
    const found = rows.row(at)
    if (!found) return undefined
    const { id } = found
    if (found.kind === 'group') return { kind: 'group', id, label: found.label }
    const { title } = found.row
    const { start, end } = datesOf(found.row, schedule)
    // One date alone makes a bar of one day.
    const [from, to] = [start ?? end, end ?? start]
    return {
      kind: 'item',
      id,
      label: title,
      // The renderer refuses an end before the start.
      bar:
        from && to && compareDates(from, to) <= 0
          ? bar(found.row, from, to)
          : undefined,
    }
  }
  function move({ barId, start, end }: TimelineScheduleChange) {
    if (schedule === undefined) return
    void props.saves.save(
      [{ id: barId, field: schedule }],
      [
        {
          id: barId,
          patch: { values: new Map([[schedule, datesValue({ start, end })]]) },
        },
      ],
    )
  }
  return (
    <Timeline
      fill
      startAtToday
      rowKind="item"
      mode="split"
      label={t('timelinePlanTitle')}
      toolbar={
        <Select
          size="sm"
          label={t('itemsScale')}
          labelHidden
          options={scales.map((value) => ({ value, label: names[value] }))}
          value={scale}
          onValueChange={(next) => {
            const chosen = scales.find((value) => value === next)
            if (chosen) props.onScaleChange(chosen)
          }}
        />
      }
      scale={scale}
      rangeStart={month(today, before)}
      rangeEnd={month(today, after)}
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
      formatCount={useCount()}
      formatClusterTitle={(count) => t('timelineClusterTitle', { count })}
      todayLabel={t('timelineToday')}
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
