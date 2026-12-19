import { useDateLabels } from './date-examples'
import type { CellContent, DisplayRow, GridColumn } from '@aster/grid'
import { useMessages, type Message } from '@aster/i18n'
import {
  Timeline,
  timelineScales,
  type TimelineBar,
  type TimelineBarNode,
  type TimelineGridConfig,
  type TimelineItemRow,
  type TimelineLaneRow,
  type TimelineMode,
  type TimelineScale,
  type TimelineTick,
} from '@aster/timeline'
import {
  Button,
  Scope,
  Tab,
  TabList,
  Tabs,
  addDays,
  dayOfWeek,
  isWeekend,
  type CalendarDate,
  type WorkCalendar,
} from '@aster/ui'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { useCallback, useState } from 'react'
import { expect, fireEvent, fn, waitFor, within } from 'storybook/test'
import { StoryLocale, useCountFormat, type Hue } from './story-locale'

type Example =
  | 'plan-gantt'
  | 'people-schedule'
  | 'scales'
  | 'scales-year'
  | 'loading'
  | 'empty'

type TodayPreset = 'default' | 'middle' | 'before-range' | 'after-range'

type Args = {
  example: Example
  theme: 'light' | 'dark'
  density: 'comfortable' | 'compact'
  locale: 'en' | 'zh-CN'
  editableSchedule?: boolean | undefined
  initialMode?: TimelineMode | undefined
  todayPreset?: TodayPreset | undefined
  grouped?: boolean | undefined
  tallLane?: boolean | undefined
  endOnJan1?: boolean | undefined
  onRangeChange: (start: number, end: number) => void
  onSplitWidthChange: (width: number) => void
}

type Translate = ReturnType<typeof useMessages>
type PlannedBar = TimelineBar & { readonly node: TimelineBarNode }

const TODAY: CalendarDate = { year: 2026, month: 12, day: 18 }
const TODAY_MIDDLE: CalendarDate = { year: 2027, month: 1, day: 15 }
const TODAY_BEFORE: CalendarDate = { year: 2026, month: 11, day: 15 }
const TODAY_AFTER: CalendarDate = { year: 2028, month: 2, day: 1 }
const RANGE_START: CalendarDate = { year: 2026, month: 12, day: 1 }
const RANGE_END: CalendarDate = { year: 2027, month: 3, day: 1 }
const SCALES_START: CalendarDate = { year: 2026, month: 12, day: 1 }
const SCALES_END: CalendarDate = { year: 2027, month: 12, day: 31 }
const SCALES_JAN1_END: CalendarDate = { year: 2027, month: 1, day: 1 }
const HOLIDAY: CalendarDate = { year: 2026, month: 12, day: 23 }

const calendar: WorkCalendar = {
  isNonWorking: (date) =>
    isWeekend(date) ||
    (date.year === HOLIDAY.year &&
      date.month === HOLIDAY.month &&
      date.day === HOLIDAY.day),
}

const firstSixOffsets = [1, 3, 6, 10, 4, 8] as const

const titleKeys = [
  'gridPlan',
  'gridDashboard',
  'gridFilters',
  'gridDefaults',
  'gridSearch',
  'gridAccess',
  'gridInvite',
  'gridExpiry',
  'gridRoles',
  'gridReports',
  'gridExport',
  'gridCharts',
  'gridDigest',
  'gridLocales',
  'gridNumerals',
  'gridDatesTask',
  'gridTimezones',
  'gridShortcuts',
] as const satisfies readonly Message[]

const personKeys = [
  'gridPersonA',
  'gridPersonB',
  'gridPersonC',
  'gridPersonD',
  'gridPersonE',
  'gridAgent',
] as const satisfies readonly Message[]

const stageKeys = [
  'gridDesign',
  'gridDevelopment',
  'gridTesting',
  'gridDeployment',
] as const satisfies readonly Message[]

const statusHues = [
  'blue',
  'purple',
  'green',
  'orange',
  'teal',
] as const satisfies readonly Hue[]

const monthKeys = [
  'timelineMonth1',
  'timelineMonth2',
  'timelineMonth3',
  'timelineMonth4',
  'timelineMonth5',
  'timelineMonth6',
  'timelineMonth7',
  'timelineMonth8',
  'timelineMonth9',
  'timelineMonth10',
  'timelineMonth11',
  'timelineMonth12',
] as const satisfies readonly Message[]

const weekdayKeys = [
  'timelineWeekday0',
  'timelineWeekday1',
  'timelineWeekday2',
  'timelineWeekday3',
  'timelineWeekday4',
  'timelineWeekday5',
  'timelineWeekday6',
] as const satisfies readonly Message[]

const barKinds = [
  {
    type: 'requirement',
    label: 'timelineTypeRequirement',
    hue: 'purple',
  },
  {
    type: 'defect',
    label: 'timelineTypeDefect',
    hue: 'red',
  },
  {
    type: 'task',
    label: 'timelineTypeTask',
    hue: 'blue',
  },
] as const satisfies readonly {
  readonly type: TimelineBar['type']
  readonly label: Message
  readonly hue: Hue
}[]

const scaleLabels: Record<TimelineScale, Message> = {
  day: 'timelineScaleDay',
  week: 'timelineScaleWeek',
  month: 'timelineScaleMonth',
  'two-months': 'timelineScaleTwoMonths',
  quarter: 'timelineScaleQuarter',
  'half-year': 'timelineScaleHalfYear',
  year: 'timelineScaleYear',
}

function resolveToday(preset: TodayPreset | undefined): CalendarDate {
  switch (preset) {
    case 'middle':
      return TODAY_MIDDLE
    case 'before-range':
      return TODAY_BEFORE
    case 'after-range':
      return TODAY_AFTER
    case 'default':
    case undefined:
      return TODAY
  }
}

function sample(seed: number, salt: number, limit: number): number {
  const mixed0 = Math.imul(seed + 1, 0x45d9f3b) ^ Math.imul(salt, 0x9e3779b1)
  const mixed1 = Math.imul(mixed0 ^ (mixed0 >>> 16), 0x45d9f3b)
  return ((mixed1 ^ (mixed1 >>> 16)) >>> 0) % limit
}

function pick<T>(values: readonly T[], index: number): T {
  const value = values.at(index % values.length)
  if (value === undefined) throw Error('TIMELINE_FIXTURE_EMPTY')
  return value
}

function monthLabel(t: Translate, month: number): string {
  return t(pick(monthKeys, month - 1))
}

function formatShortDate(t: Translate, date: CalendarDate): string {
  return t('timelineDateShort', {
    month: monthLabel(t, date.month),
    day: date.day,
  })
}

function formatUpperTick(t: Translate, tick: TimelineTick): string {
  switch (tick.unit) {
    case 'month':
      return t('timelineMonthHeader', {
        year: tick.start.year,
        month: monthLabel(t, tick.start.month),
      })
    case 'quarter':
      return t('timelineQuarterYear', {
        year: tick.start.year,
        quarter: Math.floor((tick.start.month - 1) / 3) + 1,
      })
    case 'year':
      return t('timelineYear', { year: tick.start.year })
    case 'half-year':
      return t('timelineHalfYear', { half: tick.start.month <= 6 ? 1 : 2 })
    case 'week':
      return t('timelineWeekTick', {
        month: monthLabel(t, tick.start.month),
        day: tick.start.day,
      })
    case 'day':
      return t('timelineDayTick', {
        day: tick.start.day,
        weekday: t(pick(weekdayKeys, dayOfWeek(tick.start))),
      })
  }
}

function formatLowerTick(t: Translate, tick: TimelineTick): string {
  switch (tick.unit) {
    case 'day':
      return t('timelineDayTick', {
        day: tick.start.day,
        weekday: t(pick(weekdayKeys, dayOfWeek(tick.start))),
      })
    case 'week':
      return t('timelineWeekTick', {
        month: monthLabel(t, tick.start.month),
        day: tick.start.day,
      })
    case 'month':
      return t('timelineMonthShort', {
        month: monthLabel(t, tick.start.month),
      })
    case 'quarter':
      return t('timelineQuarter', {
        quarter: Math.floor((tick.start.month - 1) / 3) + 1,
      })
    case 'half-year':
      return t('timelineHalfYear', { half: tick.start.month <= 6 ? 1 : 2 })
    case 'year':
      return t('timelineYear', { year: tick.start.year })
  }
}

function personInfo(t: Translate, index: number) {
  const key = pick(personKeys, index)
  const baseName = t(key)
  const name =
    index < personKeys.length
      ? baseName
      : t('timelinePersonIndexed', {
          name: baseName,
          index: Math.floor(index / personKeys.length) + 1,
        })
  return {
    memberId: key + '-' + String(index),
    name,
    agent: key === 'gridAgent',
  }
}

function makeBar(
  t: Translate,
  formatCount: (count: number, capped: boolean) => string,
  id: string,
  seed: number,
  start: CalendarDate,
  end: CalendarDate,
  ownerIndex: number,
  options?: {
    readonly milestone?: boolean
    readonly dimmed?: boolean
    readonly countOverride?: number
  },
): PlannedBar {
  const baseTitle = t(pick(titleKeys, seed))
  const record = t('gridRecord', { id: String(2001 + seed) })
  const title =
    seed < titleKeys.length
      ? baseTitle
      : t('gridUnique', { title: baseTitle, record })
  const kind = pick(barKinds, sample(seed, 3, barKinds.length))
  const typeLabel = t(kind.label)
  const stage = t(pick(stageKeys, sample(seed, 4, stageKeys.length)))
  const stageHue = pick(statusHues, sample(seed, 5, statusHues.length))
  const owner = personInfo(t, ownerIndex)
  const hours = 4 + sample(seed, 6, 28)
  const count = options?.countOverride ?? 1 + sample(seed, 7, 6)
  const exactCountText = formatCount(count, false)
  const startLabel = formatShortDate(t, start)
  const endLabel = formatShortDate(t, end)
  const milestone = options?.milestone === true
  const dimmed = options?.dimmed === true
  const dependencies =
    seed === 0
      ? t('timelineNoDependencies')
      : seed === 1
        ? [
            t('gridRecord', { id: '2001' }),
            t('gridRecord', { id: '2002' }),
            t('gridRecord', { id: '2003' }),
            t('gridRecord', { id: '2004' }),
            t('gridRecord', { id: '2005' }),
          ].join(', ')
        : t('gridRecord', { id: String(2000 + seed) })

  const baseDetail = {
    typeFieldLabel: t('timelineCardType'),
    nodeFieldLabel: t('timelineCardNode'),
    countFieldLabel: t('timelineCardCount'),
    countText: exactCountText,
    ownerLabel: t('timelineCardOwner'),
    owner,
    estimateLabel: t('timelineCardEstimate'),
    estimate: t('gridHours', { count: hours }),
    scheduleLabel: t('timelineCardSchedule'),
    schedule: milestone
      ? startLabel
      : t('timelineDateRange', { start: startLabel, end: endLabel }),
    dependenciesLabel: t('timelineCardDependencies'),
    dependencies,
    closeLabel: t('close'),
  }

  const base = {
    id,
    title,
    type: kind.type,
    typeLabel,
    typeHue: kind.hue,
    start,
    end,
    milestone,
    node: { label: stage, hue: stageHue },
    trailingCount: count,
    accessibleName: milestone
      ? t('timelineMilestoneName', { title, date: startLabel })
      : t('timelineBarName', { title, start: startLabel, end: endLabel }),
    accessibleDescription: dimmed
      ? t('timelineBarDescriptionDimmed', {
          type: typeLabel,
          node: stage,
          count: exactCountText,
        })
      : t('timelineBarDescription', {
          type: typeLabel,
          node: stage,
          count: exactCountText,
        }),
  }

  if (dimmed) {
    return {
      ...base,
      dimmed: true,
      detail: {
        ...baseDetail,
        filterFieldLabel: t('timelineCardFilter'),
        filterStateText: t('timelineCardFilterDimmed'),
      },
    }
  }
  return {
    ...base,
    dimmed: false,
    detail: baseDetail,
  }
}

function planBar(
  t: Translate,
  formatCount: (count: number, capped: boolean) => string,
  row: number,
  schedule?: { start: CalendarDate; end: CalendarDate },
): PlannedBar {
  const milestone = row === 3 || (row > 0 && row % 11 === 0)
  const dimmed = row === 4 || (row > 0 && row % 9 === 0)
  const offset =
    row < firstSixOffsets.length
      ? pick(firstSixOffsets, row)
      : row === 6
        ? 14
        : 1 + sample(row, 1, 14)
  const duration = milestone ? 0 : 4 + sample(row, 2, 7)
  const start = schedule?.start ?? addDays(RANGE_START, offset)
  const end = schedule?.end ?? addDays(start, duration)
  return makeBar(
    t,
    formatCount,
    'item-' + String(row),
    row,
    start,
    end,
    sample(row, 8, personKeys.length),
    { milestone, dimmed },
  )
}

function laneRow(
  t: Translate,
  formatCount: (count: number, capped: boolean) => string,
  index: number,
  origin: CalendarDate,
  example: Example,
  options?: { readonly tallLane?: boolean; readonly altResult?: boolean },
): TimelineLaneRow {
  const isScales = example === 'scales' || example === 'scales-year'
  const person = personInfo(t, options?.altResult === true ? index + 3 : index)
  let bars: TimelineBar[]
  if (options?.altResult === true) {
    bars = [
      makeBar(
        t,
        formatCount,
        'alt-' + String(index) + '-0',
        index + 50,
        addDays(origin, 2 + (index % 5)),
        addDays(origin, 6 + (index % 5)),
        index + 3,
      ),
    ]
  } else if (example === 'loading' && index === 20) {
    // Lane 20 is a known-empty loaded lane used to prove keyboard skip on delivery.
    bars = []
  } else if (options?.tallLane === true && index === 0) {
    // 15 overlapping bars stack into 15 sub-lanes (sub-lane 14 starts near Y 454).
    bars = Array.from({ length: 15 }, (_, slot) =>
      makeBar(
        t,
        formatCount,
        'tall-' + String(slot),
        slot,
        addDays(origin, 2 + (slot % 3)),
        addDays(origin, 9 + (slot % 4)),
        0,
      ),
    )
  } else if (isScales && index === 0) {
    // Adjacent 1-day bars plus a wider neighbor exercise Year-scale clusters.
    bars = [
      makeBar(
        t,
        formatCount,
        's0-d10',
        0,
        addDays(origin, 9),
        addDays(origin, 9),
        0,
      ),
      makeBar(
        t,
        formatCount,
        's0-d11',
        1,
        addDays(origin, 10),
        addDays(origin, 10),
        0,
      ),
      makeBar(
        t,
        formatCount,
        's0-wide',
        2,
        addDays(origin, 13),
        addDays(origin, 42),
        0,
      ),
    ]
  } else if (isScales && index === 1) {
    // Adjacent milestones at offsets 20 and 21 (centers 20.5 and 21.5 at Year scale).
    bars = [
      makeBar(
        t,
        formatCount,
        's1-m20',
        4,
        addDays(origin, 20),
        addDays(origin, 20),
        1,
        { milestone: true },
      ),
      makeBar(
        t,
        formatCount,
        's1-m21',
        5,
        addDays(origin, 21),
        addDays(origin, 21),
        1,
        { milestone: true },
      ),
      makeBar(
        t,
        formatCount,
        's1-late',
        6,
        addDays(origin, 90),
        addDays(origin, 120),
        1,
      ),
    ]
  } else if (isScales && index === 2) {
    // Edge milestone on Dec 1 (offset 0, center 0.5) plus an isolated mid-range milestone.
    bars = [
      makeBar(t, formatCount, 's2-m0', 7, origin, origin, 2, {
        milestone: true,
      }),
      makeBar(
        t,
        formatCount,
        's2-m55',
        8,
        addDays(origin, 55),
        addDays(origin, 55),
        2,
        { milestone: true },
      ),
    ]
  } else if (index === 0) {
    // Lane 0 intentionally packs 3 overlapping bars into 3 sub-lanes; p0-b carries count 123.
    bars = [
      makeBar(
        t,
        formatCount,
        'p0-a',
        0,
        addDays(origin, 2),
        addDays(origin, 8),
        0,
      ),
      makeBar(
        t,
        formatCount,
        'p0-b',
        1,
        addDays(origin, 4),
        addDays(origin, 11),
        0,
        { countOverride: 123 },
      ),
      makeBar(
        t,
        formatCount,
        'p0-c',
        2,
        addDays(origin, 6),
        addDays(origin, 13),
        0,
      ),
      makeBar(
        t,
        formatCount,
        'p0-d',
        3,
        addDays(origin, 15),
        addDays(origin, 20),
        0,
      ),
    ]
  } else if (index === 1) {
    // Lane 1 has 2 overlapping bars + a dimmed bar.
    bars = [
      makeBar(
        t,
        formatCount,
        'p1-a',
        4,
        addDays(origin, 1),
        addDays(origin, 7),
        1,
      ),
      makeBar(
        t,
        formatCount,
        'p1-b',
        5,
        addDays(origin, 5),
        addDays(origin, 12),
        1,
        { dimmed: true },
      ),
      makeBar(
        t,
        formatCount,
        'p1-c',
        6,
        addDays(origin, 14),
        addDays(origin, 19),
        1,
      ),
    ]
  } else if (index === 2) {
    // Lane 2 has non-overlapping bars + a milestone (1 sub-lane).
    bars = [
      makeBar(
        t,
        formatCount,
        'p2-a',
        7,
        addDays(origin, 1),
        addDays(origin, 5),
        2,
      ),
      makeBar(
        t,
        formatCount,
        'p2-m',
        8,
        addDays(origin, 8),
        addDays(origin, 8),
        2,
        { milestone: true },
      ),
      makeBar(
        t,
        formatCount,
        'p2-b',
        9,
        addDays(origin, 11),
        addDays(origin, 16),
        2,
      ),
    ]
  } else {
    const count = 2 + sample(index, 1, 4)
    bars = Array.from({ length: count }, (_, slot) => {
      const startOffset =
        slot === 0
          ? 1 + sample(index, 2, 6)
          : 2 + sample(index * 17 + slot, 3, 20)
      const milestone = slot === count - 1 && index % 4 === 0
      const duration = milestone ? 0 : 3 + sample(index * 13 + slot, 4, 8)
      const start = addDays(origin, startOffset)
      const end = addDays(start, duration)
      return makeBar(
        t,
        formatCount,
        'p' + String(index) + '-' + String(slot),
        index * 5 + slot,
        start,
        end,
        index,
        { milestone, dimmed: slot === 1 && index % 5 === 0 },
      )
    })
  }

  const totalHours = bars.reduce(
    (sum, _, slot) => sum + 4 + sample(index * 7 + slot, 9, 16),
    0,
  )
  const unscheduled = sample(index, 10, 4)
  const stats = [
    t('timelineStatScheduled', { count: bars.length }),
    t('timelineStatEstimate', { hours: totalHours }),
    t('timelineStatUnscheduled', { count: unscheduled }),
  ]

  return {
    kind: 'lane',
    id: (options?.altResult === true ? 'alt-lane-' : 'lane-') + String(index),
    header: {
      memberId: person.memberId,
      name: person.name,
      agent: person.agent,
      stats,
      statsSummary: stats.join(' '),
    },
    bars,
  }
}

type WindowBounds = { readonly start: number; readonly end: number }

function Fixture({
  locale,
  editableSchedule,
  example,
  initialMode,
  todayPreset,
  grouped,
  tallLane,
  endOnJan1,
  onRangeChange,
  onSplitWidthChange,
}: Pick<
  Args,
  | 'locale'
  | 'editableSchedule'
  | 'example'
  | 'initialMode'
  | 'todayPreset'
  | 'grouped'
  | 'tallLane'
  | 'endOnJan1'
  | 'onRangeChange'
  | 'onSplitWidthChange'
>) {
  const t = useMessages()
  const formatCount = useCountFormat()
  const isScales = example === 'scales' || example === 'scales-year'
  const [mode, setMode] = useState<TimelineMode>(initialMode ?? 'split')
  const [scale, setScale] = useState<TimelineScale>(
    example === 'scales-year' ? 'year' : example === 'scales' ? 'week' : 'day',
  )
  const defaultWidth =
    editableSchedule === true ? 520 : example === 'plan-gantt' ? 420 : 256
  const [paneWidth, setPaneWidth] = useState(defaultWidth)
  const [reportedWindows, setReportedWindows] = useState<
    readonly WindowBounds[]
  >([])
  const [deliveredWindows, setDeliveredWindows] = useState<
    readonly WindowBounds[]
  >([{ start: 0, end: 20 }])
  const [resultEpoch, setResultEpoch] = useState(0)
  const [layoutRevision, setLayoutRevision] = useState(0)
  const [limit, setLimit] = useState(200)
  const [selection, setSelection] = useState(new Set<string>())
  const [columnWidths, setColumnWidths] = useState(new Map<string, number>())

  const rangeStart = isScales ? SCALES_START : RANGE_START
  const rangeEnd = isScales
    ? endOnJan1 === true
      ? SCALES_JAN1_END
      : SCALES_END
    : RANGE_END
  const today = resolveToday(todayPreset)
  const altResult = resultEpoch > 0
  const resultKey = example + '-' + String(resultEpoch)
  const rowCount =
    example === 'empty'
      ? 0
      : example === 'plan-gantt'
        ? 10000
        : isScales
          ? 24
          : example === 'loading'
            ? limit
            : 200

  const handleRangeChange = useCallback(
    (start: number, end: number) => {
      onRangeChange(start, end)
      if (example === 'loading') {
        setReportedWindows((prev) => {
          const last = prev.at(-1)
          if (last?.start === start && last.end === end) return prev
          return [...prev, { start, end }]
        })
      }
    },
    [onRangeChange, example],
  )

  const handleWidthChange = useCallback(
    (next: number) => {
      setPaneWidth(next)
      onSplitWidthChange(next)
    },
    [onSplitWidthChange],
  )

  const dates = useDateLabels(locale)
  const [schedules, setSchedules] = useState(
    new Map<string, { start: CalendarDate; end: CalendarDate }>(),
  )
  const scheduledBar = useCallback(
    (row: number) =>
      planBar(t, formatCount, row, schedules.get('row-' + String(row))),
    [t, formatCount, schedules],
  )
  const getItemRow = useCallback(
    (index: number): TimelineItemRow | undefined => {
      if (index < 0 || index >= rowCount) return undefined
      if (grouped === true && index === 0) {
        return {
          kind: 'group',
          id: 'group-0',
          label: t('gridDesign'),
        }
      }
      const dataIndex = grouped === true ? index - 1 : index
      const bar = scheduledBar(dataIndex)
      return {
        kind: 'item',
        id: 'row-' + String(dataIndex),
        label: bar.title,
        bar,
      }
    },
    [rowCount, grouped, t, scheduledBar],
  )

  const getLaneRow = useCallback(
    (index: number): TimelineLaneRow | undefined => {
      if (example === 'empty' || index < 0 || index >= rowCount)
        return undefined
      if (example === 'loading' && !altResult) {
        const isDelivered = deliveredWindows.some(
          (w) => index >= w.start && index < w.end,
        )
        if (!isDelivered) return undefined
      }
      return laneRow(t, formatCount, index, rangeStart, example, {
        tallLane: tallLane === true,
        altResult,
      })
    },
    [
      example,
      altResult,
      deliveredWindows,
      rowCount,
      t,
      formatCount,
      rangeStart,
      tallLane,
    ],
  )

  const getGridRow = useCallback(
    (index: number): DisplayRow<number> | undefined => {
      if (index < 0 || index >= rowCount) return undefined
      if (grouped === true && index === 0) {
        return {
          kind: 'group',
          id: 'group-0',
          label: t('gridDesign'),
          count: rowCount - 1,
          countLabel: formatCount(rowCount - 1, false),
          collapsed: false,
        }
      }
      const dataIndex = grouped === true ? index - 1 : index
      return {
        kind: 'item',
        id: 'row-' + String(dataIndex),
        row: dataIndex,
        depth: 0,
        expandable: false,
        expanded: false,
      }
    },
    [rowCount, grouped, t, formatCount],
  )

  const gridColumns: GridColumn<number>[] = [
    {
      id: 'title',
      header: t('gridTitle'),
      width:
        columnWidths.get('title') ?? (editableSchedule === true ? 140 : 220),
      minWidth: 140,
      maxWidth: 420,
      rowHeader: true,
      pinned: 'start',
      cell: (row): CellContent => ({
        kind: 'text',
        text: planBar(t, formatCount, row).title,
      }),
    },
    {
      id: 'owner',
      header: t('gridOwner'),
      width: columnWidths.get('owner') ?? 140,
      minWidth: 110,
      maxWidth: 260,
      cell: (row): CellContent => {
        const owner = planBar(t, formatCount, row).detail.owner
        return {
          kind: 'person',
          memberId: owner.memberId,
          name: owner.name,
          agent: owner.agent === true,
        }
      },
    },
    {
      id: 'schedule',
      header: t('gridSchedule'),
      width:
        columnWidths.get('schedule') ?? (editableSchedule === true ? 196 : 160),
      minWidth: 120,
      maxWidth: 260,
      cell: (row): CellContent => ({
        kind: 'date',
        text: scheduledBar(row).detail.schedule,
      }),
      edit:
        editableSchedule === true
          ? {
              kind: 'dateRange',
              allowClear: false,
              value: (row) => {
                const { start, end } = scheduledBar(row)
                return { start, end }
              },
              validate: ({ start, end }) =>
                start && end ? undefined : t('dateBothRequired'),
            }
          : undefined,
    },
    {
      id: 'stage',
      header: t('gridStage'),
      width: columnWidths.get('stage') ?? 150,
      minWidth: 120,
      maxWidth: 260,
      cell: (row): CellContent => {
        const bar = planBar(t, formatCount, row)
        return {
          kind: 'node',
          name: bar.node.label,
          state: bar.typeLabel,
          hue: bar.node.hue,
        }
      },
    },
  ]

  const toolbar =
    example === 'plan-gantt' ? (
      <TabList label={t('timelineModeList')}>
        <Tab value="table">{t('timelineModeTable')}</Tab>
        <Tab value="split">{t('timelineModeSplit')}</Tab>
        <Tab value="timeline">{t('timelineModeTimeline')}</Tab>
      </TabList>
    ) : isScales ? (
      <>
        {timelineScales.map((step) => (
          <Button
            key={step}
            size="sm"
            variant={scale === step ? 'secondary' : 'ghost'}
            onClick={() => {
              setScale(step)
            }}
          >
            {t(scaleLabels[step])}
          </Button>
        ))}
      </>
    ) : example === 'loading' ? (
      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          setDeliveredWindows((prev) => [...prev, ...reportedWindows])
          setLayoutRevision((rev) => rev + 1)
        }}
      >
        {t('timelineLoad')}
      </Button>
    ) : undefined

  const gridBase = {
    label: t('gridItemsTitle'),
    columns:
      editableSchedule === true
        ? gridColumns.filter((column) => column.id !== 'owner')
        : gridColumns,
    getRow: getGridRow,
    selection,
    onSelectionChange: setSelection,
    selectRowLabel: (row: number) =>
      t('gridSelectRow', { title: planBar(t, formatCount, row).title }),
    onGroupToggle: () => undefined,
    onExpandToggle: () => undefined,
    onColumnResize: (id: string, width: number) => {
      setColumnWidths(new Map(columnWidths).set(id, width))
    },
    resizeLabel: (header: string) => t('gridResize', { header }),
    emptyText: t('gridEmpty'),
    rowNumbers: true,
    formatRowNumber: (value: number) => t('metricNumber', { value }),
    selectionHeader: t('gridSelection'),
    resizeMenu: (header: string) => t('gridColumnMenu', { header }),
    narrowLabel: t('gridNarrow'),
    widenLabel: t('gridWiden'),
  }

  const gridConfig: TimelineGridConfig<number> =
    editableSchedule === true
      ? {
          ...gridBase,
          dates,
          canEdit: (row) => scheduledBar(row).milestone !== true,
          cellStatus: () => undefined,
          onCellCommit: (commit) => {
            if (
              commit.kind !== 'dateRange' ||
              !commit.value.start ||
              !commit.value.end
            )
              throw new Error('INVALID_SCHEDULE')
            const { start, end } = commit.value
            setSchedules((current) =>
              new Map(current).set(commit.rowId, { start, end }),
            )
          },
          pendingLabel: t('gridSaving'),
          formatCommitError: ({ error }) => error,
          editDiscardedText: (header) => t('gridDiscarded', { header }),
        }
      : gridBase

  const primaryPane =
    example === 'plan-gantt' ? t('gridItemsTitle') : t('timelinePeopleColumn')
  const splitConfig = {
    width: paneWidth,
    min: 180,
    max: 640,
    defaultWidth,
    onWidthChange: handleWidthChange,
    resizeLabel: t('timelineSplitResize', { pane: primaryPane }),
    menuLabel: t('timelineSplitMenu'),
    narrowLabel: t('timelineSplitNarrow'),
    widenLabel: t('timelineSplitWiden'),
    resetLabel: t('timelineSplitReset'),
    collapseLabel: t('timelineSplitCollapse', { pane: primaryPane }),
    restoreLabel: t('timelineSplitRestore', { pane: primaryPane }),
  }

  const shared = {
    scale,
    rangeStart,
    rangeEnd,
    today,
    calendar,
    rowCount,
    resultKey,
    layoutRevision,
    onRangeChange: handleRangeChange,
    formatUpperTick: (tick: TimelineTick) => formatUpperTick(t, tick),
    formatLowerTick: (tick: TimelineTick) => formatLowerTick(t, tick),
    formatCount,
    formatClusterTitle: (count: number) => t('timelineClusterTitle', { count }),
    todayLabel: t('timelineToday'),
    emptyText: t('timelineEmpty'),
    split: splitConfig,
    toolbar,
  }

  return (
    <>
      {example === 'plan-gantt' ? (
        <Tabs
          variant="segmented"
          value={mode}
          onValueChange={(next) => {
            if (next === 'table' || next === 'split' || next === 'timeline')
              setMode(next)
          }}
        >
          <Timeline
            {...shared}
            rowKind="item"
            label={t('timelinePlanTitle')}
            mode={mode}
            tabPanelValue={mode}
            getRow={getItemRow}
            grid={gridConfig}
          />
        </Tabs>
      ) : (
        <Timeline
          {...shared}
          rowKind="lane"
          label={
            example === 'people-schedule'
              ? t('timelinePeopleTitle')
              : t('timelineTitle')
          }
          mode={mode === 'table' ? 'split' : mode}
          laneHeaderLabel={t('timelinePeopleColumn')}
          laneStatSeparator={t('laneStatSeparator')}
          laneDetailsLabel={t('timelineLaneDetails')}
          laneDetailsCloseLabel={t('close')}
          getRow={getLaneRow}
        />
      )}
      {example === 'loading' && (
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => {
              setLimit(10)
            }}
          >
            {t('gridTen')}
          </Button>
          <Button
            onClick={() => {
              setLimit(200)
            }}
          >
            {t('timelineGrow')}
          </Button>
          <Button
            onClick={() => {
              setResultEpoch((epoch) => epoch + 1)
              setLimit(10)
              setDeliveredWindows([{ start: 0, end: 10 }])
              setReportedWindows([])
              setLayoutRevision((rev) => rev + 1)
            }}
          >
            {t('timelineReplaceResult')}
          </Button>
          <Button
            onClick={() => {
              setLimit(0)
            }}
          >
            {t('gridClear')}
          </Button>
        </div>
      )}
    </>
  )
}

function DensitySwitch({
  density,
  onChange,
}: {
  density: Args['density']
  onChange: (density: Args['density']) => void
}) {
  const t = useMessages()
  const next = density === 'comfortable' ? 'compact' : 'comfortable'
  return (
    <Button
      onClick={() => {
        onChange(next)
      }}
    >
      {t(next)}
    </Button>
  )
}

function TimelineExample({
  editableSchedule,
  theme,
  density,
  locale,
  example,
  initialMode,
  todayPreset,
  grouped,
  tallLane,
  endOnJan1,
  onRangeChange,
  onSplitWidthChange,
}: Args) {
  const [override, setOverride] = useState<Args['density']>()
  const current = override ?? density
  return (
    <StoryLocale locale={locale}>
      <div className="min-w-0">
        <Scope theme={theme} density={current}>
          <Fixture
            locale={locale}
            editableSchedule={editableSchedule}
            example={example}
            initialMode={initialMode}
            todayPreset={todayPreset}
            grouped={grouped}
            tallLane={tallLane}
            endOnJan1={endOnJan1}
            onRangeChange={onRangeChange}
            onSplitWidthChange={onSplitWidthChange}
          />
          {example === 'plan-gantt' && (
            <DensitySwitch density={current} onChange={setOverride} />
          )}
        </Scope>
      </div>
    </StoryLocale>
  )
}

const meta = {
  title: 'UI/Timeline',
  component: TimelineExample,
  args: {
    theme: 'light',
    density: 'comfortable',
    locale: 'en',
    initialMode: 'split',
    todayPreset: 'default',
    grouped: false,
    tallLane: false,
    endOnJan1: false,
    onRangeChange: fn(),
    onSplitWidthChange: fn(),
  },
} satisfies Meta<typeof TimelineExample>

export default meta
type Story = StoryObj<typeof meta>

export const EditableSchedule: Story = {
  args: { example: 'plan-gantt', editableSchedule: true, initialMode: 'split' },
  play: async ({ canvas, userEvent }) => {
    const grid = await canvas.findByRole('grid', { name: 'Work items' })
    const title = await within(grid).findByText('Prepare the release plan')
    await userEvent.click(title)
    await userEvent.keyboard('{ArrowRight}{F2}')
    const dialog = await canvas.findByRole('dialog', { name: 'Schedule' })
    const start = within(dialog).getByRole('textbox', { name: 'Start' })
    await waitFor(async () => {
      await expect(start).toHaveFocus()
    })
    await expect(start).toHaveValue('2026-12-02')
    await expect(
      within(dialog).getByRole('button', {
        name: /December 23, 2026.*Non-working day/,
      }),
    ).toBeVisible()
    await expect(
      within(dialog).getByRole('button', { name: /December 18, 2026.*Today/ }),
    ).toBeVisible()
    await userEvent.keyboard('2026-12-01{Enter}')
    await expect(grid).toHaveFocus()
    await expect(
      within(grid)
        .getAllByText(/^Dec 1 .*Dec /)
        .at(0),
    ).toBeVisible()
    const gantt = canvas.getByRole('grid', { name: 'Plan Gantt' })
    await expect(
      within(gantt).getByRole('cell', {
        name: /Prepare the release plan, starts Dec 1, ends Dec/,
      }),
    ).toBeVisible()
  },
}
export const PlanGantt: Story = {
  args: { example: 'plan-gantt' },
  play: async ({ canvas, userEvent, args }) => {
    const grid = canvas.getByRole('grid', { name: 'Work items' })
    const timeline = canvas.getByRole('grid', { name: 'Plan Gantt' })
    await expect(grid).toHaveAttribute('aria-rowcount', '10001')
    await expect(timeline).toHaveAttribute('aria-rowcount', '10000')
    await expect(timeline).toHaveAttribute('aria-colcount', '1')

    // Verify row alignment between Grid and Timeline at top of 10,000 rows.
    await waitFor(async () => {
      const gridRow0 = within(grid).getAllByRole('row').at(1)
      const timelineRow0 = within(timeline).getAllByRole('row').at(0)
      await expect(gridRow0).toHaveAttribute('aria-rowindex', '2')
      await expect(timelineRow0).toHaveAttribute('aria-rowindex', '1')
      await expect(gridRow0).toHaveStyle({ height: '40px' })
      await expect(timelineRow0).toHaveStyle({ height: '40px' })
    })

    // Scroll the single shared vertical container and verify bounded virtualization + aligned row index.
    const scroller = canvas.getByTestId('timeline-scroll')
    await fireEvent.scroll(scroller, { target: { scrollTop: 20000 } })
    await waitFor(async () => {
      const timelineRows = within(timeline).getAllByRole('row')
      await expect(timelineRows.length).toBeLessThanOrEqual(30)
      await expect(timelineRows.at(-1)).toHaveAttribute('aria-rowindex', '517')
      const gridRows = within(grid).getAllByRole('row').slice(1)
      await expect(gridRows.at(-1)).toHaveAttribute('aria-rowindex', '518')
    })

    await fireEvent.scroll(scroller, { target: { scrollTop: 0 } })
    await waitFor(async () => {
      await expect(within(timeline).getAllByRole('row').at(0)).toHaveAttribute(
        'aria-rowindex',
        '1',
      )
      await expect(within(grid).getAllByRole('row').at(1)).toHaveAttribute(
        'aria-rowindex',
        '2',
      )
    })

    // Verify active row sync and resolve the active gridcell accessible name & aria-describedby description.
    const firstGridRow = within(grid).getAllByRole('row').at(1)
    if (!firstGridRow) throw Error('TIMELINE_GRID_ROW_0')
    await userEvent.click(
      within(firstGridRow).getByText('Prepare the release plan'),
    )
    await expect(grid).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    await expect(timeline).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-bar-2-item-2$/),
    )
    const activeRow2 = within(timeline).getByRole('row', {
      name: 'Add saved filters',
    })
    const activeCell = within(activeRow2).getByRole('cell', {
      name: /Add saved filters, starts Dec 7, ends Dec \d+/,
    })
    await expect(activeCell).toHaveAttribute(
      'id',
      expect.stringMatching(/-bar-2-item-2$/),
    )
    await expect(activeCell).toHaveAttribute('aria-colindex', '1')
    await expect(activeCell).toHaveAccessibleDescription(
      /Requirement|Defect|Task/,
    )

    // APG window splitter: primary-pane name, aria-controls, measured min reserve,
    // and mixed menu-collapse + separator-Enter restore preserving widened width.
    const split = canvas.getByRole('separator', {
      name: 'Resize Work items pane',
    })
    await expect(split).toHaveAttribute('aria-controls')
    await expect(split).toHaveAttribute('aria-valuenow', '420')

    // Widen via menu from 420 -> 452, collapse via menu, then restore via separator Enter -> MUST restore 452!
    const splitMenu = canvas.getByRole('button', { name: 'Pane split options' })
    const commitsBeforeMenu = args.onSplitWidthChange.mock.calls.length
    await userEvent.click(splitMenu)
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: 'Widen left pane' }),
    )
    await waitFor(async () => {
      await expect(args.onSplitWidthChange).toHaveBeenCalledTimes(
        commitsBeforeMenu + 1,
      )
      await expect(split).toHaveAttribute('aria-valuenow', '452')
    })
    await userEvent.click(splitMenu)
    await userEvent.click(
      await canvas.findByRole('menuitem', { name: 'Collapse Work items pane' }),
    )
    await waitFor(async () => {
      await expect(canvas.queryByRole('menu')).toBeNull()
      await expect(split).toHaveAttribute('aria-valuenow', '0')
    })
    await userEvent.click(canvas.getByRole('button', { name: 'Today' }))
    await userEvent.tab()
    await expect(split).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(split).toHaveAttribute('aria-valuenow', '452')
    await expect(split).toHaveFocus()

    // Keyboard resize & Home minimum reserve.
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    await expect(split).toHaveAttribute('aria-valuenow', '388')
    await userEvent.keyboard('{Home}')
    await expect(split).not.toHaveAttribute('aria-valuenow', '180')
    await waitFor(async () => {
      const restoredGrid = canvas.getByRole('grid', { name: 'Work items' })
      await expect(
        within(restoredGrid).getByText('Assignee'),
      ).toBeInTheDocument()
    })
    // Enter collapses and restores the minimum reserved width (never 0 or 180).
    await userEvent.keyboard('{Enter}')
    await expect(split).toHaveAttribute('aria-valuenow', '0')
    await expect(split).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await expect(split).not.toHaveAttribute('aria-valuenow', '0')
    await expect(split).not.toHaveAttribute('aria-valuenow', '180')
    await expect(split).toHaveFocus()

    // Verify primary pointerdown is default-prevented, transfers focus to separator, and commits once on release.
    await userEvent.tab({ shift: true })
    const gridBeforeDrag = canvas.getByRole('grid', { name: 'Work items' })
    await expect(gridBeforeDrag).toHaveFocus()
    const commitsBeforeDrag = args.onSplitWidthChange.mock.calls.length
    const splitSecondaryAllowed = fireEvent.pointerDown(split, {
      pointerId: 1,
      button: 1,
      clientX: 400,
      cancelable: true,
    })
    await expect(splitSecondaryAllowed).toBe(true)
    await expect(gridBeforeDrag).toHaveFocus()
    const splitPrimaryAllowed = fireEvent.pointerDown(split, {
      pointerId: 1,
      button: 0,
      clientX: 400,
      cancelable: true,
    })
    await expect(splitPrimaryAllowed).toBe(false)
    await expect(split).toHaveFocus()
    await fireEvent.pointerMove(split, { pointerId: 1, clientX: 424 })
    await expect(args.onSplitWidthChange).toHaveBeenCalledTimes(
      commitsBeforeDrag,
    )
    await fireEvent.pointerUp(split, { pointerId: 1, clientX: 424 })
    await expect(split).toHaveFocus()
    await expect(args.onSplitWidthChange).toHaveBeenCalledTimes(
      commitsBeforeDrag + 1,
    )

    // Focus Timeline via Tab from splitter and confirm keyboard navigation stays synced with Grid.
    const restoredGrid = canvas.getByRole('grid', { name: 'Work items' })
    const restoredRow0 = within(restoredGrid).getAllByRole('row').at(1)
    if (!restoredRow0) throw Error('TIMELINE_RESTORED_GRID_ROW_0')
    await userEvent.click(
      within(restoredRow0).getByText('Prepare the release plan'),
    )
    await expect(restoredGrid).toHaveFocus()
    await userEvent.tab()
    await expect(split).toHaveFocus()
    await userEvent.tab()
    await expect(timeline).toHaveFocus()
    await userEvent.keyboard('{ArrowDown}')
    await expect(timeline).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-bar-1-item-1$/),
    )
    await expect(restoredGrid).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-1-\d+$/),
    )

    // Verify all three view modes via APG segmented Tabs including Table -> Timeline remount with live lower ticks & Today.
    const modeTabs = canvas.getByRole('tablist', { name: 'View modes' })
    await expect(
      within(modeTabs).getByTestId('tabs-indicator'),
    ).toHaveAttribute('data-tabs-indicator', '')
    await expect(canvas.getByRole('tabpanel')).toHaveAttribute('tabindex', '-1')
    await userEvent.click(within(modeTabs).getByRole('tab', { name: 'Table' }))
    await expect(
      within(modeTabs).getByRole('tab', { name: 'Table' }),
    ).toHaveAttribute('aria-selected', 'true')
    await expect(canvas.queryByRole('grid', { name: 'Plan Gantt' })).toBeNull()
    await expect(canvas.getByRole('grid', { name: 'Work items' })).toBeVisible()

    await userEvent.click(
      within(modeTabs).getByRole('tab', { name: 'Timeline' }),
    )
    await expect(
      within(modeTabs).getByRole('tab', { name: 'Timeline' }),
    ).toHaveAttribute('aria-selected', 'true')
    await expect(canvas.queryByRole('grid', { name: 'Work items' })).toBeNull()
    await expect(canvas.getByRole('grid', { name: 'Plan Gantt' })).toBeVisible()
    await waitFor(async () => {
      await expect(canvas.getByText('18 F')).toBeVisible()
    })

    await userEvent.click(
      within(modeTabs).getByRole('tab', { name: 'Table + Timeline' }),
    )
    await expect(
      within(modeTabs).getByRole('tab', { name: 'Table + Timeline' }),
    ).toHaveAttribute('aria-selected', 'true')
    await expect(canvas.getByRole('grid', { name: 'Work items' })).toBeVisible()
    await expect(canvas.getByRole('grid', { name: 'Plan Gantt' })).toBeVisible()
    await waitFor(async () => {
      await expect(canvas.getByText('18 F')).toBeVisible()
    })
  },
}

export const PeopleSchedule: Story = {
  args: { example: 'people-schedule' },
  play: async ({ canvas, userEvent }) => {
    const timeline = canvas.getByRole('grid', { name: 'People schedule' })
    await expect(timeline).toHaveAttribute('aria-rowcount', '200')
    await expect(timeline).toHaveAttribute('aria-colcount', '-1')

    // Verify packing: lane 0 stacks 3 overlapping bars into 3 sub-lanes, lane 2 fits in 1 sub-lane.
    await waitFor(async () => {
      const rows = within(timeline).getAllByRole('row')
      const lane0 = rows.at(0)
      const lane2 = rows.at(2)
      await expect(lane0).toHaveStyle({ height: '104px' })
      await expect(lane2).not.toHaveStyle({ height: '104px' })
      if (!lane0) throw Error('TIMELINE_LANE_0')
      const cells = within(lane0).getAllByRole('cell')
      await expect(cells.length).toBeGreaterThanOrEqual(3)
      await expect(cells.at(0)).toHaveStyle({ translate: '80px 6px' })
      await expect(cells.at(1)).toHaveStyle({ translate: '160px 38px' })
      await expect(cells.at(2)).toHaveStyle({ translate: '240px 70px' })
    })

    // Verify decorative lane stat separators carry aria-hidden while accessible summary stays a clean sentence.
    const statSeparators = canvas.getAllByText('·')
    await expect(statSeparators.length).toBeGreaterThanOrEqual(6)
    for (const separator of statSeparators) {
      await expect(separator).toHaveAttribute('aria-hidden', 'true')
    }

    // Single tab stop on timeline pane + single lane-details disclosure button (NOT one per row).
    const splitMenuButton = canvas.getByRole('button', {
      name: 'Pane split options',
    })
    const todayButton = canvas.getByRole('button', { name: 'Today' })
    const laneDetailsButton = canvas.getByRole('button', {
      name: 'Active assignee details',
    })
    const split = canvas.getByRole('separator', {
      name: 'Resize Assignee pane',
    })
    await userEvent.tab()
    await expect(splitMenuButton).toHaveFocus()
    await userEvent.tab()
    await expect(todayButton).toHaveFocus()
    await userEvent.tab()
    await expect(laneDetailsButton).toHaveFocus()
    // Keyboard disclosure of active lane name & full stats summary.
    await userEvent.keyboard('{Enter}')
    const laneDialog = await canvas.findByRole('dialog')
    await waitFor(async () => {
      await expect(within(laneDialog).getByText('Maya Patel')).toBeVisible()
      await expect(
        within(laneDialog).getByText(/4 scheduled.*unscheduled/),
      ).toBeVisible()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('dialog')).toBeNull()
      await expect(laneDetailsButton).toHaveFocus()
    })
    await userEvent.tab()
    await expect(split).toHaveFocus()
    await userEvent.tab()
    await expect(timeline).toHaveFocus()

    const assertActiveBar = async (
      expectedSuffix: RegExp,
      expectedName: RegExp,
      expectedColIndex: number,
      expectedDescMatch: RegExp,
    ) => {
      await expect(timeline).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(expectedSuffix),
      )
      const cell = within(timeline).getByRole('cell', { name: expectedName })
      await expect(cell).toHaveAttribute(
        'id',
        expect.stringMatching(expectedSuffix),
      )
      await expect(cell).toHaveAttribute(
        'aria-colindex',
        String(expectedColIndex),
      )
      await expect(cell).toHaveAccessibleDescription(expectedDescMatch)
    }

    await assertActiveBar(
      /-bar-0-p0-a$/,
      /Prepare the release plan, starts Dec 3, ends Dec 9/,
      1,
      /Maya Patel.*4 scheduled/,
    )
    await userEvent.keyboard('{ArrowRight}')
    await assertActiveBar(
      /-bar-0-p0-b$/,
      /Refresh the project dashboard, starts Dec 5, ends Dec 12/,
      2,
      /Maya Patel.*123/,
    )
    await userEvent.keyboard('{ArrowLeft}')
    await assertActiveBar(
      /-bar-0-p0-a$/,
      /Prepare the release plan, starts Dec 3, ends Dec 9/,
      1,
      /Maya Patel.*4 scheduled/,
    )
    await userEvent.keyboard('{End}')
    await assertActiveBar(
      /-bar-0-p0-d$/,
      /Set default views, starts Dec 16, ends Dec 21/,
      4,
      /Maya Patel.*4 scheduled/,
    )
    await userEvent.keyboard('{Home}')
    await assertActiveBar(
      /-bar-0-p0-a$/,
      /Prepare the release plan, starts Dec 3, ends Dec 9/,
      1,
      /Maya Patel.*4 scheduled/,
    )
    await userEvent.keyboard('{ArrowDown}')
    await assertActiveBar(
      /-bar-1-p1-a$/,
      /Refine search results, starts Dec 2, ends Dec 8/,
      1,
      /Leo Park.*3 scheduled/,
    )
    await userEvent.keyboard('{ArrowUp}')
    await assertActiveBar(
      /-bar-0-p0-a$/,
      /Prepare the release plan, starts Dec 3, ends Dec 9/,
      1,
      /Maya Patel.*4 scheduled/,
    )

    // Move to p0-b (count = 123, multi-dependency list), open detail card with Enter,
    // verify exact uncapped count "123" (never "123+") and full unwrapped values, then Escape returns focus.
    await userEvent.keyboard('{ArrowRight}{Enter}')
    const dialog = await canvas.findByRole('dialog')
    await waitFor(async () => {
      await expect(dialog).toBeVisible()
      await expect(
        within(dialog).getByRole('button', { name: 'Close' }),
      ).toHaveFocus()
      await expect(within(dialog).getByText('Type')).toBeVisible()
      await expect(within(dialog).getByText('Current stage')).toBeVisible()
      await expect(within(dialog).getByText('Sub-items')).toBeVisible()
      await expect(within(dialog).getByText('123')).toBeVisible()
      await expect(within(dialog).queryByText('123+')).toBeNull()
      await expect(within(dialog).getByText('Owner')).toBeVisible()
      await expect(within(dialog).getByText('Estimate')).toBeVisible()
      await expect(within(dialog).getByText('Schedule')).toBeVisible()
      await expect(within(dialog).getByText('Dependencies')).toBeVisible()
      await expect(
        within(dialog).getByText(
          'WEB-2001, WEB-2002, WEB-2003, WEB-2004, WEB-2005',
        ),
      ).toBeVisible()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('dialog')).toBeNull()
      await expect(timeline).toHaveFocus()
    })

    // Hover preserves a separate focused control (Today button stays focused while card opens).
    await userEvent.tab({ shift: true })
    await expect(split).toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect(laneDetailsButton).toHaveFocus()
    await userEvent.tab({ shift: true })
    await expect(todayButton).toHaveFocus()
    const firstBar = within(timeline).getAllByRole('button').at(0)
    if (!firstBar) throw Error('TIMELINE_FIRST_BAR')
    await expect(firstBar).toHaveAccessibleName(
      'Prepare the release plan, starts Dec 3, ends Dec 9',
    )
    // After a scroll only a pointer move with a distance opens a card, and a simulated hover has none.
    await fireEvent.pointerMove(firstBar, { movementX: 1 })
    await userEvent.hover(firstBar)
    const hoverCard = await canvas.findByRole('dialog')
    await waitFor(async () => {
      await expect(hoverCard).toBeVisible()
      await expect(todayButton).toHaveFocus()
    })
    // Hover -> Enter on focused timeline transitions the hover card into interactive focus.
    await userEvent.tab()
    await userEvent.tab()
    await userEvent.tab()
    await expect(timeline).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    await waitFor(async () => {
      const interactive = canvas.getByRole('dialog')
      await expect(
        within(interactive).getByRole('button', { name: 'Close' }),
      ).toHaveFocus()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('dialog')).toBeNull()
      await expect(timeline).toHaveFocus()
    })
    await userEvent.unhover(firstBar)

    // Verify horizontal virtualization via the bottom strip and Today scroll action.
    const strip = canvas.getByTestId('timeline-horizontal-strip')
    await expect(canvas.getByText('18 F')).toBeVisible()
    await fireEvent.scroll(strip, { target: { scrollLeft: 2400 } })
    await waitFor(async () => {
      await expect(canvas.queryByText('18 F')).toBeNull()
    })
    await userEvent.click(todayButton)
    await waitFor(async () => {
      await expect(canvas.getByText('18 F')).toBeVisible()
    })
  },
}

export const Scales: Story = {
  args: { example: 'scales' },
  play: async ({ canvas, userEvent }) => {
    const timeline = canvas.getByRole('grid', { name: 'Project timeline' })
    const checks: readonly {
      readonly button: string
      readonly upper: string
      readonly lower: string
      readonly wideWidth: string
    }[] = [
      { button: 'Day', upper: 'Dec 2026', lower: '18 F', wideWidth: '1200px' },
      {
        button: 'Week',
        upper: 'Dec 2026',
        lower: 'Dec 14',
        wideWidth: '600px',
      },
      { button: 'Month', upper: 'Q4 2026', lower: 'Dec', wideWidth: '300px' },
      { button: '2 Months', upper: '2026', lower: 'Dec', wideWidth: '180px' },
      { button: 'Quarter', upper: '2026', lower: 'Dec', wideWidth: '120px' },
      { button: 'Half year', upper: '2026', lower: 'Q4', wideWidth: '60px' },
      { button: 'Year', upper: '2026', lower: 'H2', wideWidth: '30px' },
    ]

    for (const check of checks) {
      await userEvent.click(canvas.getByRole('button', { name: check.button }))
      await waitFor(async () => {
        await expect(canvas.getAllByText(check.upper).length).toBeGreaterThan(0)
        await expect(canvas.getAllByText(check.lower).length).toBeGreaterThan(0)
      })
      const lane0 = within(timeline).getAllByRole('row').at(0)
      if (!lane0) throw Error('SCALES_LANE_0')
      const wideCell = within(lane0).getByRole('cell', {
        name: /Add saved filters/,
      })
      await expect(wideCell).toHaveStyle({ width: check.wideWidth })
    }

    await userEvent.click(canvas.getByRole('button', { name: 'Week' }))
  },
}

export const ScalesYear: Story = {
  args: { example: 'scales-year' },
  play: async ({ canvas, userEvent }) => {
    const timeline = canvas.getByRole('grid', { name: 'Project timeline' })
    const lane0 = await waitFor(() => {
      const row = within(timeline).getAllByRole('row').at(0)
      if (!row) throw Error('SCALES_YEAR_LANE_0')
      return row
    })

    // Lane 0 clusters s0-d10 (Dec 10), s0-d11 (Dec 11), and wider neighbor s0-wide (Dec 14..Jan 12).
    const clusterTrigger = within(lane0).getByRole('button', {
      name: '3 overlapping items',
    })
    await userEvent.click(clusterTrigger)
    const chooser = await canvas.findByRole('dialog')
    await waitFor(async () => {
      await expect(
        within(chooser).getByText('3 overlapping items'),
      ).toBeVisible()
    })
    // Select choice 1 (Prepare the release plan).
    await userEvent.click(
      within(chooser).getByRole('button', { name: /Prepare the release plan/ }),
    )
    await waitFor(async () => {
      await expect(
        within(canvas.getByRole('dialog')).getByText(
          'Prepare the release plan',
        ),
      ).toBeVisible()
      await expect(timeline).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(/-bar-0-s0-d10$/),
      )
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('dialog')).toBeNull()
      await expect(timeline).toHaveFocus()
    })

    // Open chooser again and select choice 2 (Refresh the project dashboard).
    await userEvent.click(clusterTrigger)
    const chooser2 = await canvas.findByRole('dialog')
    await userEvent.click(
      within(chooser2).getByRole('button', {
        name: /Refresh the project dashboard/,
      }),
    )
    await waitFor(async () => {
      await expect(
        within(canvas.getByRole('dialog')).getByText(
          'Refresh the project dashboard',
        ),
      ).toBeVisible()
      await expect(timeline).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(/-bar-0-s0-d11$/),
      )
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('dialog')).toBeNull()
      await expect(timeline).toHaveFocus()
    })

    // Regression 07.3: Pressing Enter on clustered item s0-d11 opens its detail card DIRECTLY,
    // NEVER the cluster chooser, and Escape restores grid focus.
    await userEvent.keyboard('{Enter}')
    const directCard = await canvas.findByRole('dialog')
    await waitFor(async () => {
      await expect(
        within(directCard).getByText('Refresh the project dashboard'),
      ).toBeVisible()
      await expect(
        within(directCard).queryByText('3 overlapping items'),
      ).toBeNull()
      await expect(within(directCard).getByText('Dependencies')).toBeVisible()
    })
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('dialog')).toBeNull()
      await expect(timeline).toHaveFocus()
    })

    // Lane 1 adjacent milestones (Dec 21 & Dec 22) share one chooser trigger while keeping individual cells.
    const lane1 = within(timeline).getAllByRole('row').at(1)
    if (!lane1) throw Error('SCALES_YEAR_LANE_1')
    await expect(
      within(lane1).getByRole('button', { name: '2 overlapping items' }),
    ).toBeInTheDocument()
    await userEvent.keyboard('{ArrowDown}')
    await expect(timeline).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-bar-1-s1-m20$/),
    )
    await userEvent.keyboard('{ArrowRight}')
    await expect(timeline).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-bar-1-s1-m21$/),
    )
  },
}

export const Loading: Story = {
  args: { example: 'loading' },
  play: async ({ canvas, userEvent, args }) => {
    const timeline = canvas.getByRole('grid', { name: 'Project timeline' })
    const scroller = canvas.getByTestId('timeline-scroll')

    // Assert tight initial half-open range bounds and settled deduplication on 1 px scroll.
    await waitFor(async () => {
      await expect(args.onRangeChange).toHaveBeenCalled()
    })
    const initialCall = args.onRangeChange.mock.calls.at(-1)
    if (!initialCall) throw Error('MISSING_INITIAL_RANGE')
    await expect(initialCall[0]).toBe(0)
    await expect(initialCall[1]).toBeGreaterThanOrEqual(8)
    await expect(initialCall[1]).toBeLessThanOrEqual(24)
    const countAfterInit = args.onRangeChange.mock.calls.length
    await fireEvent.scroll(scroller, { target: { scrollTop: 1 } })
    await expect(args.onRangeChange).toHaveBeenCalledTimes(countAfterInit)

    // Scroll deep so detached row 0 stays outside reported window, and unloaded skeletons appear.
    await fireEvent.scroll(scroller, { target: { scrollTop: 3200 } })
    await waitFor(async () => {
      const lastRange = args.onRangeChange.mock.calls.at(-1)
      await expect(lastRange?.[0]).toBeGreaterThan(20)
      await expect(within(timeline).getAllByRole('row').at(-1)).toHaveAttribute(
        'aria-busy',
        'true',
      )
    })

    // Move to loaded row 19 and test pending move cancellation with Escape.
    await fireEvent.scroll(scroller, { target: { scrollTop: 900 } })
    const row19 = await waitFor(() =>
      within(timeline).getByRole('row', { name: 'Leo Park 4' }),
    )
    const row19Bar = within(row19).getAllByRole('button').at(0)
    if (!row19Bar) throw Error('MISSING_ROW_19_BAR')
    await userEvent.click(row19Bar)
    await canvas.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('dialog')).toBeNull()
      await expect(timeline).toHaveFocus()
    })
    await expect(timeline).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-bar-19-/),
    )

    // Press ArrowDown into unloaded row 20, verify range callback covers row 20, then Escape restores row 19.
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(async () => {
      const covers20 = args.onRangeChange.mock.calls.some(
        ([s, e]) => s <= 20 && e > 20,
      )
      await expect(covers20).toBe(true)
    })
    await userEvent.keyboard('{Escape}')
    await expect(timeline).toHaveAttribute(
      'aria-activedescendant',
      expect.stringMatching(/-bar-19-/),
    )

    // Press ArrowDown again into unloaded row 20, then deliver ONLY the reported windows ->
    // skips known-empty lane 20 and lands on lane 21!
    await userEvent.keyboard('{ArrowDown}')
    await userEvent.click(
      canvas.getByRole('button', { name: 'Deliver reported window' }),
    )
    await waitFor(async () => {
      await expect(timeline).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(/-bar-21-/),
      )
    })

    // Shrink 200 -> 10 commits bounded row 9; regrowing to 200 MUST stay at row 9.
    await userEvent.click(canvas.getByRole('button', { name: 'First ten' }))
    await waitFor(async () => {
      await expect(timeline).toHaveAttribute('aria-rowcount', '10')
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(0, 10)
      await expect(timeline).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(/-bar-9-/),
      )
    })
    await userEvent.click(
      canvas.getByRole('button', { name: 'Restore 200 rows' }),
    )
    await waitFor(async () => {
      await expect(timeline).toHaveAttribute('aria-rowcount', '200')
      await expect(timeline).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(/-bar-9-/),
      )
    })

    // Ctrl+End into unloaded row 199, then replace result -> cancels pending move and reports new result window once.
    const row9Bar = within(timeline).getAllByRole('button').at(0)
    if (!row9Bar) throw Error('MISSING_ROW_9_BAR')
    await userEvent.click(row9Bar)
    await canvas.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await waitFor(async () => {
      await expect(canvas.queryByRole('dialog')).toBeNull()
      await expect(timeline).toHaveFocus()
    })
    await userEvent.keyboard('{Control>}{End}{/Control}')
    const callsBeforeReplace = args.onRangeChange.mock.calls.length
    await userEvent.click(
      canvas.getByRole('button', { name: 'Replace result' }),
    )
    await waitFor(async () => {
      await expect(timeline).toHaveAttribute('aria-rowcount', '10')
      await expect(args.onRangeChange.mock.calls.length).toBeGreaterThan(
        callsBeforeReplace,
      )
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(0, 10)
      await expect(timeline).toHaveAttribute(
        'aria-activedescendant',
        expect.stringMatching(/-bar-0-alt-0-0$/),
      )
    })

    await userEvent.click(canvas.getByRole('button', { name: 'Clear results' }))
    await waitFor(async () => {
      await expect(timeline).toHaveAttribute('aria-rowcount', '0')
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(0, 0)
      await expect(timeline).not.toHaveAttribute('aria-activedescendant')
    })
  },
}

export const Empty: Story = {
  args: { example: 'empty' },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByText('No scheduled items')).toBeVisible()
    const timeline = canvas.getByRole('grid', { name: 'Project timeline' })
    await expect(timeline).toHaveAttribute('aria-rowcount', '0')
    await expect(timeline).not.toHaveAttribute('aria-activedescendant')
    await waitFor(async () => {
      await expect(args.onRangeChange).toHaveBeenLastCalledWith(0, 0)
    })
  },
}
