import { useMessages } from '@aster/i18n/work-items'
import {
  overloads,
  Timeline,
  type TimelineBar,
  type TimelineLaneRow,
} from '@aster/timeline'
import { useState } from 'react'
import { periodAt, showsDay } from '../chart-period'
import { useDateTexts } from '../dates'
import { hoursOf } from '../fields/numbers'
import { mostDays } from '../people/api'
import type { PeopleChartContext } from '../people/chart-context'
import { projectHues, type Lane, type LaneBar } from '../people/lanes'
import { PeriodControl, ZoomSlider } from './chart-controls'
import { useTicks } from './ticks'
import { useCount } from './use-count'

const defaultWidth = 260

function useLaneBar({ today, lanes }: PeopleChartContext) {
  const t = useMessages()
  const texts = useDateTexts(today)
  const hues = projectHues(
    lanes.flatMap(({ bars }) => bars.map(({ item }) => item)),
  )
  return ({ id, name, agent }: Lane, bar: LaneBar): TimelineBar => {
    const { item, start, end, minutes } = bar
    const { recordTitle: title, projectName, projectId } = item
    const hue = hues.get(projectId) ?? 'gray'
    const [from, to] = [texts.date(start), texts.date(end)]
    const estimate =
      minutes === undefined
        ? undefined
        : t('timelineStatEstimate', { hours: hoursOf(minutes) })
    const node = item.kind === 'node' ? item.name : undefined
    const shared = {
      id: bar.id,
      title,
      typeLabel: projectName,
      typeHue: hue,
      start,
      end,
      accessibleName: t('timelineBarName', { title, start: from, end: to }),
      accessibleDescription: [projectName, node, estimate]
        .filter((part) => part !== undefined)
        .reduce((value, summary) =>
          t('timelineLinkSummary', { value, summary }),
        ),
    }
    const detail = {
      typeFieldLabel: t('peopleProject'),
      nodeFieldLabel: t('timelineCardNode'),
      ownerLabel: t('timelineCardOwner'),
      owner: { memberId: id, name, agent },
      estimateLabel: t('timelineCardEstimate'),
      estimate: estimate ?? t('gridBlank'),
      scheduleLabel: t('timelineCardSchedule'),
      schedule: texts.range(start, end),
      closeLabel: t('close'),
    }
    return node === undefined
      ? { ...shared, detail }
      : { ...shared, detail, node: { label: node, hue } }
  }
}

// The plan of each person, side by side.
export default function PeopleChart({
  context,
}: {
  context: PeopleChartContext
}) {
  const { locale, today, calendar, lanes, scale, period, shown } = context
  const { onChartChange } = context
  const t = useMessages()
  const texts = useDateTexts(today)
  const ticks = useTicks(texts)
  const laneBar = useLaneBar(context)
  const [width, setWidth] = useState(defaultWidth)
  const pane = t('timelinePeopleColumn')
  // Dates in words, for whoever cannot see the marks.
  function overDates(over: ReturnType<typeof overloads>) {
    return over
      .map(({ start, end, days }) =>
        days === 1 ? texts.date(start) : texts.range(start, end),
      )
      .reduce((value, summary) => t('timelineLinkSummary', { value, summary }))
  }
  function stats({ summary }: Lane, overDays: number) {
    if (!summary) return [t('timelineStatScheduled', { count: 0 })]
    const { scheduledCount, allocatedMinutes } = summary
    const open = summary.unscheduledCount + summary.incompleteCount
    return [
      t('timelineStatScheduled', { count: scheduledCount }),
      ...(allocatedMinutes === undefined
        ? []
        : [
            t('timelineStatEstimate', {
              hours: hoursOf(Number(allocatedMinutes)),
            }),
          ]),
      ...(overDays > 0 ? [t('peopleOver', { count: overDays })] : []),
      ...(open > 0 ? [t('timelineStatUnscheduled', { count: open })] : []),
    ]
  }
  function showToday() {
    if (period) onChartChange({ period: periodAt(period, today) })
  }
  function row(at: number): TimelineLaneRow | undefined {
    const lane = lanes.at(at)
    if (!lane) return undefined
    const { id, name, bars, load } = lane
    const over = load ? overloads(load) : []
    const parts = stats(
      lane,
      over.reduce((total, { days }) => total + days, 0),
    )
    const summary = parts.join(' ')
    return {
      kind: 'lane',
      id,
      header: {
        memberId: id,
        name,
        agent: lane.agent,
        stats: parts,
        statsSummary:
          over.length > 0
            ? t('peopleOverDates', { summary, dates: overDates(over) })
            : summary,
      },
      bars: bars.map((bar) => laneBar(lane, bar)),
      load,
    }
  }
  return (
    <Timeline
      fill
      startAtToday
      rowKind="lane"
      mode="split"
      label={t('timelinePeopleTitle')}
      toolbar={
        <>
          <PeriodControl
            locale={locale}
            today={today}
            calendar={calendar}
            period={period}
            placeholder={t('peopleAround')}
            most={{ days: mostDays, text: t('peopleTooLong') }}
            onChange={onChartChange}
          />
          <ZoomSlider scale={scale} onChange={onChartChange} />
        </>
      }
      scale={scale}
      rangeId={period ? undefined : 'around'}
      rangeStart={shown.start}
      rangeEnd={shown.end}
      today={today}
      calendar={calendar}
      rowCount={context.rowCount}
      resultKey={context.resultKey}
      layoutRevision={context.revision}
      onRangeChange={(_, end) => {
        context.onReach(end)
      }}
      getRow={row}
      onOpen={(id) => {
        for (const { bars } of lanes)
          for (const bar of bars) if (bar.id === id) context.onOpen(bar.item)
      }}
      focusRef={context.focusRef}
      formatUpperTick={ticks.upper}
      formatLowerTick={ticks.lower}
      formatCount={useCount()}
      formatClusterTitle={(count) => t('timelineClusterTitle', { count })}
      todayLabel={t('timelineToday')}
      onShowToday={period && !showsDay(period, today) ? showToday : undefined}
      emptyText={t(context.rowCount === 0 ? 'peopleNothing' : 'timelineEmpty')}
      laneHeaderLabel={pane}
      laneStatSeparator={t('laneStatSeparator')}
      laneDetailsLabel={t('timelineLaneDetails')}
      laneDetailsCloseLabel={t('close')}
      formatLoad={(planned) =>
        t('timelineStatEstimate', { hours: hoursOf(planned) })
      }
      split={{
        width,
        min: 180,
        max: 480,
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
