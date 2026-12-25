import type { GridDatesConfig } from '@aster/grid'
import { useMessages, type Message } from '@aster/i18n/work-items'
import {
  formatCalendarDate,
  parseDateRange,
  type CalendarDate,
} from '@aster/ui'

export function useDateLabels(
  locale: 'en' | 'zh-CN',
): Pick<GridDatesConfig, 'labels' | 'locale' | 'weekStartsOn' | 'parse'> {
  const t = useMessages()
  const blank = t('gridBlank')
  const errors = {
    invalidDateText: t('dateInvalid'),
    invalidOrderText: t('dateOrder'),
  }
  return {
    locale,
    weekStartsOn: locale === 'zh-CN' ? 1 : 0,
    parse(text) {
      const parts = text
        .split('→')
        .map((part) => (part.trim() === blank ? '' : part.trim()))
      if (parts.length > 2) return undefined
      const { start, end, error } = parseDateRange(
        parts[0] ?? '',
        parts[1] ?? '',
        errors,
      )
      if (error !== undefined || (!start && !end)) return undefined
      return { start, end }
    },
    labels: {
      startLabel: t('dateStart'),
      endLabel: t('dateEnd'),
      placeholder: t('datePlaceholder'),
      previousMonthLabel: t('datePrevious'),
      nextMonthLabel: t('dateNext'),
      clearLabel: t('dateClear'),
      ...errors,
      todayLabel: t('timelineToday'),
      inRangeLabel: t('dateIncluded'),
      nonWorkingLabel: t('dateNonWorking'),
    },
  }
}

const months = [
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

export function useDateTexts(today: CalendarDate) {
  const t = useMessages()
  const blank = t('gridBlank')
  function month(number: number) {
    const key = months.at(number - 1)
    if (key === undefined) throw Error('MONTH_UNKNOWN')
    return t(key)
  }
  // The year matters only when it is another one.
  function date(value: CalendarDate) {
    return value.year === today.year
      ? t('timelineDateShort', { month: month(value.month), day: value.day })
      : t('viewDate', { date: formatCalendarDate(value) })
  }
  function range(
    start: CalendarDate | undefined,
    end: CalendarDate | undefined,
    format = date,
  ) {
    return t('timelineDateRange', {
      start: start ? format(start) : blank,
      end: end ? format(end) : blank,
    })
  }
  return { month, date, range }
}
