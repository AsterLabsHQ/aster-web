import type { MetricDisplay } from './data/api'
import { compareDecimals } from './decimals'

type Group = { key: string | null; label: string }
export type Row = { groups: Group[]; values: Map<string, string | null> }

function compareDates(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0
}

export function ordered(
  rows: Row[],
  { type, sort }: MetricDisplay,
  dateAxes: readonly number[],
  locale: string,
) {
  function by(
    value: (row: Row) => string | null | undefined,
    compare: (left: string, right: string) => number,
  ) {
    return rows.sort((a, b) => {
      const left = value(a)
      const right = value(b)
      if (left == null || right == null)
        return left == null ? (right == null ? 0 : 1) : -1
      return sort?.direction === 'desc'
        ? compare(right, left)
        : compare(left, right)
    })
  }

  if (sort && 'measureId' in sort)
    return by((row) => row.values.get(sort.measureId), compareDecimals)

  // Query order can differ from the displayed axis, especially for a series split.
  const axis =
    sort?.dimension ??
    (type === 'line' || type === 'area' ? dateAxes.at(0) : undefined)
  if (axis === undefined) return rows
  if (dateAxes.includes(axis))
    return by((row) => {
      const key = row.groups.at(axis)?.key
      return key === '' ? null : key
    }, compareDates)

  const collator = new Intl.Collator(locale, { numeric: true })
  return by(
    (row) => {
      const group = row.groups.at(axis)
      return !group || group.key === null || group.key === ''
        ? null
        : group.label
    },
    (left, right) => collator.compare(left, right),
  )
}
