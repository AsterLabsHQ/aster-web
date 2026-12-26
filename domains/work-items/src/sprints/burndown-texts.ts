import type { useMessages } from '@aster/i18n/work-items'
import { parseCalendarDate, type TrendLine } from '@aster/ui'
import type { useDateTexts } from '../dates'
import type { SprintReport } from './api'
import { burndownOf } from './burndown'

// The days of a sprint in words, for its chart and for its table.
export function burndownTexts(
  t: ReturnType<typeof useMessages>,
  report: SprintReport,
  { date }: ReturnType<typeof useDateTexts>,
) {
  const burndown = burndownOf(report)
  if (!burndown) return
  const { remaining, inScope, guide } = burndown
  const format = (value: number) => t('sprintNumber', { value })
  const cell = (value: number | undefined) =>
    value === undefined ? t('sprintUnknown') : format(value)
  const points = burndown.points.map(
    ({ date: day, remaining: left, inScope: count }, index) => {
      const label =
        day === undefined ? t('sprintStart') : date(parseCalendarDate(day))
      return {
        id: String(index),
        label,
        cells: [label, cell(left), cell(count)],
        hint:
          count === undefined
            ? label
            : left === undefined
              ? t('sprintDayUnknown', { date: label, count })
              : t('sprintDayHint', { date: label, left, count }),
      }
    },
  )
  const lines: readonly TrendLine[] = [
    { id: 'all', name: t('sprintScope'), tone: 'quiet', values: inScope },
    { id: 'left', name: t('sprintOpen'), tone: 'strong', values: remaining },
  ]
  return {
    format,
    points,
    lines,
    guide: guide && { ...guide, name: t('sprintGuide') },
    columns: [
      { id: 'day', name: t('sprintDay') },
      { id: 'left', name: t('sprintOpen') },
      { id: 'all', name: t('sprintScope') },
    ],
    // Days to come have no numbers.
    rows: points.slice(0, report.dailyTrend.length + 1),
  }
}
