import { useMessages, type Message } from '@aster/i18n/work-items'
import type { TimelineTick } from '@aster/timeline'
import { dayOfWeek } from '@aster/ui'
import { useDateTexts } from '../dates'

const weekdays = [
  'timelineWeekday0',
  'timelineWeekday1',
  'timelineWeekday2',
  'timelineWeekday3',
  'timelineWeekday4',
  'timelineWeekday5',
  'timelineWeekday6',
] as const satisfies readonly Message[]

function quarterOf({ start }: TimelineTick) {
  return Math.floor((start.month - 1) / 3) + 1
}

export function useTicks({ month }: ReturnType<typeof useDateTexts>) {
  const t = useMessages()
  function lower(tick: TimelineTick) {
    const { start } = tick
    switch (tick.unit) {
      case 'day': {
        const weekday = weekdays[dayOfWeek(start)]
        return t('timelineDayTick', { day: start.day, weekday: t(weekday) })
      }
      case 'week':
        return t('timelineWeekTick', {
          month: month(start.month),
          day: start.day,
        })
      case 'month':
        return t('timelineMonthShort', { month: month(start.month) })
      case 'quarter':
        return t('timelineQuarter', { quarter: quarterOf(tick) })
      case 'half-year':
        return t('timelineHalfYear', { half: start.month <= 6 ? 1 : 2 })
      case 'year':
        return t('timelineYear', { year: start.year })
    }
  }
  function upper(tick: TimelineTick) {
    const { start } = tick
    switch (tick.unit) {
      case 'month':
        return t('timelineMonthHeader', {
          year: start.year,
          month: month(start.month),
        })
      case 'quarter':
        return t('timelineQuarterYear', {
          year: start.year,
          quarter: quarterOf(tick),
        })
      case 'day':
      case 'week':
      case 'half-year':
      case 'year':
        return lower(tick)
    }
  }
  return { lower, upper }
}
