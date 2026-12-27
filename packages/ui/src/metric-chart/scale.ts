import { rounded, ticksTo, type PlotSize } from '../chart-shapes'
import type { Column } from './model'

export function metricTicks(series: readonly Pick<Column, 'values'>[]) {
  let low = 0
  let high = 0
  let whole = true
  for (const { values } of series) {
    for (const value of values) {
      if (value == null || !Number.isFinite(value)) continue
      low = Math.min(low, value)
      high = Math.max(high, value)
      if (!Number.isInteger(value)) whole = false
    }
  }
  if (whole && low === 0 && Number.isSafeInteger(high)) return ticksTo(high)
  const minimum = whole
    ? 1
    : Math.max(-low, high) >= 0.01
      ? 0.01
      : Number.MIN_VALUE
  const target = Math.max(high / 4 - low / 4, minimum)
  const base = Math.max(Number.MIN_VALUE, 10 ** Math.floor(Math.log10(target)))
  const step =
    [1, 2, 5].map((x) => x * base).find((x) => x >= target) ?? base * 10
  const first = Math.floor(low / step)
  const last = Math.ceil(high / step)
  const ticks = Array.from({ length: last - first + 1 }, (_, index) =>
    Number(((first + index) * step).toPrecision(14)),
  )
  // At the limits of floating point, a rounded mark may lie beyond the number range.
  if (!ticks.every(Number.isFinite) || ticks.length < 2) {
    const end = Math.max(-low, high)
    return [...(low < 0 ? [-end] : []), 0, ...(high > 0 ? [end] : [])]
  }
  return ticks
}

export function metricAxis(
  ticks: readonly number[],
  size: PlotSize,
  horizontal: boolean,
) {
  const first = ticks.at(0) ?? 0
  const last = ticks.at(-1) ?? 1
  const divisor = Math.max(-first, last) || 1
  const start = first / divisor
  const range = last / divisor - start
  const position = (value: number) => {
    const part = (value / divisor - start) / range
    return rounded(horizontal ? part * size.width : (1 - part) * size.height)
  }
  function rule(value: number) {
    const at = String(position(value))
    return horizontal
      ? 'M' + at + ' 0V' + String(size.height)
      : 'M0 ' + at + 'H' + String(size.width)
  }
  return {
    position,
    zero: position(0),
    grid: ticks
      .filter((v) => v !== 0)
      .map(rule)
      .join(''),
    origin: rule(0),
  }
}

export type Axis = ReturnType<typeof metricAxis>
