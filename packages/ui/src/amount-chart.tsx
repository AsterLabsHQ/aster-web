import {
  amountKeys,
  drawAmounts,
  type Amount,
  type AmountNames,
} from './amount-scale'
import {
  ChartFrame,
  type ChartFrameProps,
  type ChartPoint,
} from './chart-frame'
import { ticksTo } from './chart-shapes'

export type AmountChartProps = Pick<ChartFrameProps, 'label' | 'format'> & {
  readonly points: readonly (ChartPoint & Amount)[]
  readonly names: AmountNames
}

// How much stands on each day, against how much fits into it.
export function AmountChart({
  label,
  points,
  format,
  names,
}: AmountChartProps) {
  const ticks = ticksTo(
    Math.max(1, ...points.flatMap(({ value, limit }) => [value, limit])),
  )
  return (
    <ChartFrame
      label={label}
      points={points}
      format={format}
      ticks={ticks}
      keys={amountKeys(names)}
      draw={(size) => drawAmounts(size, points, ticks)}
    />
  )
}
