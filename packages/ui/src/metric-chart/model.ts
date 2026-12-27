import type { ReturnFocus } from '../opening'

export type MetricSeries = {
  readonly id: string
  readonly name: string
  readonly values: readonly (number | null)[]
  // The original spelling, including values that cannot safely be plotted.
  readonly exact?: readonly (string | null)[] | undefined
  readonly slot?: number | undefined
}

export type MetricChartProps = {
  readonly kind: string
  readonly label: string
  readonly categories: readonly string[]
  readonly series: readonly MetricSeries[]
  readonly format: (value: number) => string
  readonly labels: {
    readonly other: string
    readonly category: string
    readonly table: string
    readonly chart: string
    readonly missing: string
    readonly empty: string
  }
  readonly showValues?: boolean | undefined
  readonly onSelect?:
    | ((category: number, series: number, returnFocus: ReturnFocus) => void)
    | undefined
}

export type Column = MetricSeries & {
  readonly color: number
  readonly index: number
  readonly unsafe?: boolean
}
export type Choice = { readonly category: number; readonly series: number }
export type Plot = {
  readonly chart: MetricChartProps
  readonly columns: readonly Column[]
  readonly pick: (choice: Choice, focus: ReturnFocus) => void
  readonly choose: (choice: Choice) => void
}

export const colors = [0, 1, 2, 3, 4, 5, 6, 7]
export const otherColor = colors.length

// Keep the slots of the remaining series. A new series gets the first free one.
export function seriesSlots(
  series: readonly MetricSeries[],
  previous: ReadonlyMap<string, number>,
) {
  const visible = series.slice(0, colors.length)
  const free = new Set(colors)
  const next = new Map<string, number>()
  function reserve(id: string, slot?: number) {
    if (!next.has(id) && slot !== undefined && free.delete(slot))
      next.set(id, slot)
  }
  for (const item of visible) reserve(item.id, item.slot)
  for (const item of visible) reserve(item.id, previous.get(item.id))
  for (const item of visible) reserve(item.id, free.values().next().value)
  return next.size === previous.size &&
    visible.every(({ id }) => previous.get(id) === next.get(id))
    ? previous
    : next
}

function decimal(value: number) {
  const [base = '', exponent = '0'] = String(value).split('e')
  const [whole = '', fraction = ''] = base.split('.')
  return {
    coefficient: BigInt(whole + fraction),
    scale: fraction.length - Number(exponent),
  }
}

function atScale(term: ReturnType<typeof decimal>, scale: number) {
  return term.coefficient * 10n ** BigInt(scale - term.scale)
}

// Align decimal places before adding so cancellation cannot erase a smaller term.
export function sumKnown(
  values: readonly (number | null | undefined)[],
): number | null | 'unsafe' {
  const known = values.filter((value): value is number => value != null)
  if (!known.length) return null
  if (!known.every(Number.isFinite)) return 'unsafe'
  const terms = known.map(decimal)
  const scale = terms.reduce((n, term) => Math.max(n, term.scale), 0)
  const sum = terms.reduce((n, term) => n + atScale(term, scale), 0n)
  const value = Number(String(sum) + 'e-' + String(scale))
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER)
    return 'unsafe'
  const roundTrip = decimal(value)
  const common = Math.max(roundTrip.scale, scale)
  return atScale(roundTrip, common) ===
    atScale({ coefficient: sum, scale }, common)
    ? value
    : 'unsafe'
}

export function chartColumns(
  { series, labels, categories }: MetricChartProps,
  slots: ReadonlyMap<string, number>,
): readonly Column[] {
  const main = series.slice(0, colors.length).map((item, index) => ({
    ...item,
    index,
    color: slots.get(item.id) ?? index,
  }))
  const rest = series.slice(colors.length)
  if (!rest.length) return main
  const sums = categories.map((_, row) =>
    sumKnown(rest.map((item) => item.values.at(row))),
  )
  return [
    ...main,
    {
      id: '',
      index: colors.length,
      color: otherColor,
      name: labels.other,
      values: sums.map((sum) => (sum === 'unsafe' ? null : sum)),
      unsafe: sums.includes('unsafe'),
    },
  ]
}

export function valueText(
  chart: MetricChartProps,
  column: MetricSeries,
  row: number,
) {
  const value = column.values.at(row)
  return value == null ? chart.labels.missing : chart.format(value)
}

export function describe(
  chart: MetricChartProps,
  columns: readonly MetricSeries[],
  row: number,
) {
  const values = columns.map(
    (column) => column.name + ' ' + valueText(chart, column, row),
  )
  return [chart.categories.at(row), ...values].join(' · ')
}

export function canPlot(
  { categories, series }: MetricChartProps,
  columns: readonly Column[],
) {
  // Check individual values too. An invalid number must never disappear inside Other.
  if (columns.some((column) => column.unsafe === true)) return false
  return [...series, ...columns].every((column) =>
    categories.every((_, row) => {
      const value = column.values.at(row)
      return value == null
        ? column.exact?.at(row) == null
        : Number.isFinite(value)
    }),
  )
}
