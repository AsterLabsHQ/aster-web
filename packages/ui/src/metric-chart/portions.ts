import { rounded } from '../chart-shapes'
import { otherColor, sumKnown, type MetricChartProps } from './model'

export type Part = {
  readonly name: string
  readonly value: number
  readonly color: number
  readonly row: number
  readonly end: number
}
export function portions(chart: MetricChartProps): Part[] {
  const { categories, series, labels } = chart
  const [column] = series
  if (
    series.length !== 1 ||
    !column ||
    column.values.some((value) => value != null && value < 0)
  )
    return []
  const present = categories.flatMap((name, row) => {
    const value = column.values.at(row)
    return value == null || value === 0 ? [] : [{ name, row, value }]
  })
  const shown = present.length > 6 ? 5 : present.length
  const head = present
    .slice(0, shown)
    .map((part, color) => ({ ...part, color }))
  const tail = present.slice(shown)
  const [first] = tail
  const other = sumKnown(tail.map((part) => part.value))
  if (other === 'unsafe') return []
  if (first && other != null)
    head.push({
      name: labels.other,
      row: first.row,
      value: other,
      color: otherColor,
    })
  const total = sumKnown(head.map((part) => part.value))
  if (typeof total !== 'number' || total <= 0) return []
  const parts: Part[] = []
  const terms: number[] = []
  for (const part of head) {
    terms.push(part.value)
    const running = sumKnown(terms)
    if (typeof running !== 'number') return []
    parts.push({ ...part, end: running / total })
  }
  return parts
}

export function ring(parts: readonly Part[], width: number) {
  const center = width / 2
  const outer = center * 0.95
  const inner = outer * 0.64
  function point(fraction: number, radius: number) {
    const angle = 2 * Math.PI * fraction
    return (
      String(rounded(center + radius * Math.sin(angle))) +
      ' ' +
      String(rounded(center - radius * Math.cos(angle)))
    )
  }
  function arc(from: number, to: number, radius: number, clockwise: boolean) {
    // Two half arcs also draw a single whole circle.
    const r = String(rounded(radius))
    const move = 'A' + r + ' ' + r + ' 0 0 ' + (clockwise ? '1 ' : '0 ')
    return move + point((from + to) / 2, radius) + move + point(to, radius)
  }
  function at(x: number, y: number) {
    if (width <= 0) return
    const radius = Math.hypot(x - center, y - center)
    if (radius > outer || radius < inner) return
    const angle = Math.atan2(x - center, center - y) / (2 * Math.PI)
    const fraction = angle < 0 ? 1 + angle : angle
    return parts.find((part) => part.end > fraction)
  }
  const shapes = parts.map(({ color, end }, index) => {
    const from = index === 0 ? 0 : (parts.at(index - 1)?.end ?? 0)
    const d =
      'M' +
      point(from, outer) +
      arc(from, end, outer, true) +
      'L' +
      point(end, inner) +
      arc(end, from, inner, false) +
      'Z'
    return { color, mark: 'slice' as const, d }
  })
  return { at, shapes }
}
