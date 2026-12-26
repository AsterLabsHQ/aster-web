import {
  addDays,
  diffDays,
  formatCalendarDate,
  parseCalendarDate,
  type TrendGuide,
  type TrendLine,
} from '@aster/ui'
import type { SprintReport } from './api'

type Point = {
  // Without a date: what the sprint started with.
  readonly date?: string
  readonly remaining?: number
  readonly inScope?: number
}

// A sprint that ends later than this has no day to aim at yet.
const mostAhead = 366

// The days of a sprint from its start to its end, or to today when it takes longer.
export function burndownOf({
  sprint: { dueDate },
  committed,
  dailyTrend,
}: Pick<SprintReport, 'sprint' | 'committed' | 'dailyTrend'>) {
  const last = dailyTrend.at(-1)
  if (!last) return
  const end = parseCalendarDate(last.date)
  const left =
    dueDate === undefined
      ? undefined
      : diffDays(end, parseCalendarDate(dueDate))
  const ahead = left !== undefined && left <= mostAhead ? left : undefined
  const points: readonly Point[] = [
    { remaining: committed.itemCount, inScope: committed.itemCount },
    ...dailyTrend,
    ...Array.from({ length: Math.max(ahead ?? 0, 0) }, (_, index) => ({
      date: formatCalendarDate(addDays(end, index + 1)),
    })),
  ]
  const until = dailyTrend.length + (ahead ?? 0)
  return {
    points,
    remaining: points.map((point) => point.remaining),
    inScope: points.map((point) => point.inScope),
    // Nothing to aim at without a day to be done.
    guide:
      ahead !== undefined && until > 0 && committed.itemCount > 0
        ? { from: committed.itemCount, until }
        : undefined,
  } satisfies {
    points: readonly Point[]
    remaining: TrendLine['values']
    inScope: TrendLine['values']
    guide: Omit<TrendGuide, 'name'> | undefined
  }
}
