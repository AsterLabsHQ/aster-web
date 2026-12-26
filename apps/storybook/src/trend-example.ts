import type { useMessages } from '@aster/i18n/stories'
import type { TrendLine } from '@aster/ui'

// Eight days of twelve. Nobody knows what was left on the fourth.
const left = [12, 12, 10, undefined, 9, 9, 6, 5] as const
const all = [12, 12, 13, 13, 13, 14, 14, 14] as const
const days = 12

export function trendExample(t: ReturnType<typeof useMessages>) {
  const format = (value: number) => t('metricNumber', { value })
  const text = (value: number | undefined) =>
    value === undefined ? t('sprintUnknown') : format(value)
  const points = Array.from({ length: days }, (_, index) => {
    const [open, count] = [left.at(index), all.at(index)]
    const label = t('metricNumber', { value: index + 1 })
    const known = index < all.length
    return {
      id: String(index),
      label,
      hint:
        known && count !== undefined && open !== undefined
          ? t('sprintDayHint', { date: label, left: open, count })
          : label,
      cells: [label, text(open), text(count)],
      known,
    }
  })
  const lines: readonly TrendLine[] = [
    {
      id: 'all',
      name: t('sprintScope'),
      tone: 'quiet',
      values: Array.from({ length: days }, (_, index) =>
        index < all.length ? all.at(index) : undefined,
      ),
    },
    {
      id: 'left',
      name: t('sprintOpen'),
      tone: 'strong',
      values: Array.from({ length: days }, (_, index) =>
        index < left.length ? left.at(index) : undefined,
      ),
    },
  ]
  return {
    format,
    points,
    lines,
    guide: { name: t('sprintGuide'), from: 12, until: days - 1 },
    columns: [
      { id: 'day', name: t('sprintDay') },
      { id: 'left', name: t('sprintOpen') },
      { id: 'all', name: t('sprintScope') },
    ],
    rows: points.filter(({ known }) => known),
    cards: [
      { id: 'start', label: t('sprintCommitted'), value: 12, format },
      { id: 'added', label: t('sprintAdded'), value: 2, format },
      { id: 'done', label: t('mineFinished'), value: 9, format },
    ],
  }
}
