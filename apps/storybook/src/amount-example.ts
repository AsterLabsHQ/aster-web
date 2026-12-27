import type { useMessages } from '@aster/i18n/stories'
import type { AmountChartProps } from '@aster/ui'

// A week with a full day, too much on another, half a day off and work on a day off.
const week = [
  { value: 8, limit: 8 },
  { value: 10, limit: 8 },
  { value: 3, limit: 4 },
  { value: 0, limit: 8 },
  { value: 2, limit: 0 },
] as const

export function amountExample(
  t: ReturnType<typeof useMessages>,
): Omit<AmountChartProps, 'label'> {
  const format = (hours: number) => t('workTimeHours', { hours })
  return {
    format,
    names: {
      value: t('myTimeLogged'),
      over: t('myTimeOver'),
      limit: t('myTimeAvailable'),
    },
    points: week.map((day, index) => {
      const label = t('metricNumber', { value: index + 1 })
      return {
        ...day,
        id: String(index),
        label,
        hint: t('myTimeDayHint', {
          date: label,
          logged: format(day.value),
          available: format(day.limit),
        }),
      }
    }),
  }
}
