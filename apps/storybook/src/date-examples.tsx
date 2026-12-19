import type {
  GridColumn,
  GridCellCommit,
  GridDateRangeValue,
  GridDatesConfig,
  CellContent,
} from '@aster/grid'
import { useMessages } from '@aster/i18n'
import {
  Button,
  isWeekend,
  formatCalendarDate,
  parseDateRange,
} from '@aster/ui'
import { useState } from 'react'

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

function december(day: number) {
  return { year: 2026, month: 12, day }
}
export function useDateConfig(locale: 'en' | 'zh-CN'): GridDatesConfig {
  return {
    ...useDateLabels(locale),
    today: december(18),
    calendar: { isNonWorking: isWeekend },
  }
}

export function useDateColumns(
  locale: 'en' | 'zh-CN',
  cells: ReadonlyMap<string, GridCellCommit>,
) {
  const t = useMessages()
  const dates = useDateConfig(locale)
  const [expanded, setExpanded] = useState(false)
  function saved(row: number, column: string) {
    const cell = cells.get(String(row) + ':' + column)
    return cell?.kind === 'dateRange' ? cell.value : undefined
  }
  function schedule(row: number): GridDateRangeValue {
    const prior = saved(row, 'schedule')
    if (prior) return prior
    switch (row % 4) {
      case 0:
        return { start: december(11), end: december(22) }
      case 1:
        return { start: december(14) }
      case 2:
        return { end: december(20) }
      default:
        return {}
    }
  }
  function review(row: number): GridDateRangeValue {
    return (
      saved(row, 'review') ?? {
        start: december(16),
        end: december(18),
      }
    )
  }
  function cell({ start, end }: GridDateRangeValue): CellContent {
    if (!start && !end) return { kind: 'empty' }
    return {
      kind: 'date',
      text: t('timelineDateRange', {
        start: start ? formatCalendarDate(start) : t('gridBlank'),
        end: end ? formatCalendarDate(end) : t('gridBlank'),
      }),
    }
  }
  const columns: GridColumn<number>[] = [
    {
      id: 'schedule',
      header: t('gridSchedule'),
      width: 244,
      minWidth: 116,
      maxWidth: 350,
      cell: (row) => cell(schedule(row)),
      edit: { kind: 'dateRange', value: schedule },
    },
    {
      id: 'review',
      header: t('dateReview'),
      width: expanded ? 244 : 116,
      minWidth: 104,
      maxWidth: 350,
      cell: (row) => cell(review(row)),
      edit: {
        kind: 'dateRange',
        value: review,
        allowClear: false,
        validate: ({ start, end }) =>
          start && end ? undefined : t('dateBothRequired'),
      },
    },
  ]
  const controls = (
    <Button
      onClick={() => {
        setExpanded(true)
      }}
      disabled={expanded}
    >
      {t('dateShowFull')}
    </Button>
  )
  return { dates, columns, controls }
}
