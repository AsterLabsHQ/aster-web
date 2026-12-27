import { bar, widest, gap } from '../amount-scale'
import type { ChartInk } from '../chart-frame'
import { rounded, type PlotSize } from '../chart-shapes'
import { trendShapes } from '../trend-scale'
import type { Column } from './model'
import type { Axis } from './scale'

export type Positions = {
  readonly axis: Axis
  readonly size: PlotSize
  readonly count: number
  readonly columns: readonly Column[]
}
export type Drawing = {
  readonly shapes: readonly ChartInk[]
  readonly hit: (row: number, x: number, y: number) => number | undefined
}
export type Draw = (data: Positions) => Drawing

export function groupedBars(
  { size, count, columns, axis }: Positions,
  horizontal: boolean,
): Drawing {
  const band = (horizontal ? size.height : size.width) / count
  const width = Math.min(
    widest,
    (band - (columns.length - 1) * gap) / columns.length,
  )
  const stride = width + gap
  const offset = (band - (columns.length * stride - gap)) / 2
  const shapes = columns.map(({ values, color }, index) => ({
    color,
    mark: 'solid' as const,
    d: values
      .map((value, row) =>
        value == null
          ? ''
          : bar(
              row * band + offset + index * stride,
              width,
              axis.position(value),
              axis.zero,
              horizontal,
            ),
      )
      .join(''),
  }))
  function hit(row: number, x: number, y: number) {
    const slot = Math.floor(((horizontal ? y : x) - offset + gap / 2) / stride)
    const index = Math.max(0, Math.min(columns.length - 1, slot))
    return columns.at(index)?.values.at(row) == null ? undefined : index
  }
  return { shapes, hit }
}

function dot(x: number, y: number) {
  return (
    'M' +
    String(rounded(x - 3)) +
    ' ' +
    String(y) +
    'a3 3 0 1 0 6 0a3 3 0 1 0 -6 0'
  )
}

export function connected(
  { size, count, columns, axis }: Positions,
  fill: boolean,
): Drawing {
  const x = (row: number) => rounded(((row + 0.5) * size.width) / count)
  const scale = trendShapes(x, axis.position, axis.zero)
  const areas: ChartInk[] = []
  const lines: ChartInk[] = []
  for (const { values, color } of columns) {
    const visible = values.map((value) => value ?? undefined)
    if (fill) areas.push({ color, mark: 'area', d: scale.area(visible) })
    lines.push({ color, mark: 'line', d: scale.line(visible) })
    lines.push({
      color,
      mark: 'point',
      d: values
        .map((value, row) =>
          value === null ? '' : dot(x(row), axis.position(value)),
        )
        .join(''),
    })
  }
  // Two points under the same target need a choice. The table lets each be opened.
  function hit(row: number, _x: number, y: number) {
    const candidates = columns.filter(({ values }) => {
      const value = values.at(row)
      return value != null && Math.abs(axis.position(value) - y) <= widest / 2
    })
    return candidates.length === 1 ? candidates.at(0)?.index : undefined
  }
  return { shapes: [...areas, ...lines], hit }
}
