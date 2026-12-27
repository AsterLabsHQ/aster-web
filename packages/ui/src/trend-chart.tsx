import { ChartFrame, type ChartFrameProps } from './chart-frame'
import {
  drawTrend,
  ticksFor,
  trendKeys,
  type TrendGuide,
  type TrendLine,
} from './trend-scale'

export type TrendChartProps = Pick<
  ChartFrameProps,
  'label' | 'points' | 'format'
> & {
  readonly lines: readonly TrendLine[]
  readonly guide?: TrendGuide | undefined
}

// Counts over the days as lines.
export function TrendChart({
  label,
  points,
  format,
  lines,
  guide,
}: TrendChartProps) {
  const ticks = ticksFor(lines, guide)
  return (
    <ChartFrame
      label={label}
      points={points}
      format={format}
      ticks={ticks}
      keys={trendKeys(lines, guide)}
      draw={(size) => drawTrend(size, points.length, ticks, lines, guide)}
    />
  )
}
