import {
  gridOf,
  rounded,
  type ChartKey,
  type Drawn,
  type PlotSize,
} from './chart-shapes'

export type Amount = {
  readonly value: number
  // What fits into the point. More than that stands out.
  readonly limit: number
}

export type AmountNames = {
  readonly value: string
  readonly over: string
  readonly limit: string
}
export const amountKeys = ({
  value,
  over,
  limit,
}: AmountNames): readonly ChartKey[] => [
  { name: value, tone: 'bar' },
  { name: over, tone: 'over' },
  { name: limit, tone: 'limit' },
]

export const widest = 24
const corner = 4
// Between the part that fits and the part above it.
export const gap = 2

// A bar with round corners at its end. The other end stands on the axis or on another bar.
export function bar(
  x: number,
  width: number,
  top: number,
  bottom: number,
  horizontal = false,
) {
  const tall = Math.abs(bottom - top)
  if (tall === 0 || width <= 0) return ''
  const round = Math.min(corner, tall, width / 2)
  const r = String(rounded(round))
  const sign = top < bottom ? -1 : 1
  const point = (a: number, b: number) =>
    horizontal
      ? String(rounded(b)) + ' ' + String(rounded(a))
      : String(rounded(a)) + ' ' + String(rounded(b))
  const across = horizontal ? 'v' : 'h'
  const along = horizontal ? 'H' : 'V'
  const sweep = horizontal === sign > 0 ? '1' : '0'
  const arc = 'a' + r + ' ' + r + ' 0 0 ' + sweep + ' '
  return (
    'M' +
    point(x, bottom) +
    along +
    String(rounded(top - sign * round)) +
    arc +
    point(round, sign * round) +
    across +
    String(rounded(width - 2 * round)) +
    arc +
    point(round, -sign * round) +
    along +
    String(rounded(bottom)) +
    'Z'
  )
}

export function drawAmounts(
  size: PlotSize,
  amounts: readonly Amount[],
  ticks: readonly number[],
): readonly Drawn[] {
  const top = ticks.at(-1) ?? 1
  const y = (value: number) => size.height - (value * size.height) / top
  const column = size.width / amounts.length
  const width = Math.min(widest, column * 0.6)
  const shapes = amounts.map(({ value, limit }, index) => {
    const middle = (index + 0.5) * column
    const x = middle - width / 2
    const within = Math.min(value, limit)
    const half = Math.min(width * 0.75, column / 2)
    return {
      bar: bar(x, width, y(within), size.height),
      over:
        value > limit
          ? bar(
              x,
              width,
              y(value),
              limit > 0
                ? Math.max(y(limit) - gap, y(value) + gap)
                : size.height,
            )
          : '',
      limit:
        limit > 0
          ? `M${String(rounded(middle - half))} ${String(rounded(y(limit)))}h${String(rounded(2 * half))}`
          : '',
    }
  })
  return [
    gridOf(size, ticks),
    { d: shapes.map((shape) => shape.bar).join(''), tone: 'bar' },
    { d: shapes.map((shape) => shape.over).join(''), tone: 'over' },
    { d: shapes.map((shape) => shape.limit).join(''), tone: 'limit' },
  ]
}
