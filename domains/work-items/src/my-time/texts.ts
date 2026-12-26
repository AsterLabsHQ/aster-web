import type { useMessages } from '@aster/i18n/work-items'
import {
  dayOfWeek,
  parseCalendarDate,
  type AmountChartProps,
  type CalendarDate,
  type MetricCardProps,
} from '@aster/ui'
import { formatDuration } from '../work-time/texts'
import type { TimePage } from './api'
import { availableOf, daysWithoutEntries } from './days'

type Say = ReturnType<typeof useMessages>
const weekdays = [
  'timelineWeekday0',
  'timelineWeekday1',
  'timelineWeekday2',
  'timelineWeekday3',
  'timelineWeekday4',
  'timelineWeekday5',
  'timelineWeekday6',
] as const

export function cardsOf(t: Say, overview: TimePage, today: string) {
  const {
    days,
    totalActualMinutes,
    totalStandardMinutes,
    totalAvailableMinutes = totalStandardMinutes,
    availableSaturationPercent,
  } = overview
  const format = (minutes: number) => formatDuration(t, minutes)
  const share =
    availableSaturationPercent === undefined
      ? undefined
      : Math.round(Number(availableSaturationPercent))
  return [
    {
      id: 'logged',
      label: t('myTimeLogged'),
      value: totalActualMinutes,
      format,
    },
    {
      id: 'available',
      label: t('myTimeAvailable'),
      value: totalAvailableMinutes,
      format,
      // Somebody who works other hours, or was away, sees what the calendar expects.
      detail:
        totalAvailableMinutes === totalStandardMinutes
          ? undefined
          : t('myTimeStandard', { duration: format(totalStandardMinutes) }),
    },
    {
      id: 'share',
      label: t('myTimeShare'),
      value: share ?? 0,
      format: (value: number) =>
        share === undefined ? t('gridBlank') : t('myTimePercent', { value }),
      tone: share !== undefined && share > 100 ? 'risk' : 'default',
    },
    {
      id: 'missing',
      label: t('myTimeMissing'),
      value: daysWithoutEntries(days, today),
      format: (value: number) => t('sprintNumber', { value }),
    },
  ] satisfies readonly (MetricCardProps & { id: string })[]
}

// The days of the period in words, for their chart and for the table.
export function daysOf(
  t: Say,
  { days }: TimePage,
  date: (day: CalendarDate) => string,
) {
  const points = days.map((day) => {
    const when = parseCalendarDate(day.workDate)
    const available = availableOf(day)
    const logged = formatDuration(t, day.actualMinutes)
    const room = formatDuration(t, available)
    const name = date(when)
    const weekday = weekdays.at(dayOfWeek(when)) ?? 'timelineWeekday0'
    return {
      id: day.workDate,
      label:
        days.length > 7
          ? name
          : t('timelineDayTick', { day: when.day, weekday: t(weekday) }),
      hint: t('myTimeDayHint', { date: name, logged, available: room }),
      value: day.actualMinutes / 60,
      limit: available / 60,
      cells: [name, logged, room],
    }
  })
  return {
    points,
    rows: points,
    names: {
      value: t('myTimeLogged'),
      over: t('myTimeOver'),
      limit: t('myTimeAvailable'),
    } satisfies AmountChartProps['names'],
    format: (hours: number) => t('workTimeHours', { hours }),
    columns: [
      { id: 'day', name: t('sprintDay') },
      { id: 'logged', name: t('myTimeLogged') },
      { id: 'available', name: t('myTimeAvailable') },
    ],
  }
}
