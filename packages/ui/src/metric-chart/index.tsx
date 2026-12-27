import { useState, type ComponentType, type ReactNode } from 'react'
import { Button } from '../controls'
import type { ReturnFocus } from '../opening'
import { Area } from './area'
import { Bar } from './bar'
import { Donut, acceptsDonut } from './donut'
import { HorizontalBar } from './horizontal-bar'
import { Indicator } from './indicator'
import { Line } from './line'
import {
  canPlot,
  chartColumns,
  colors,
  seriesSlots,
  type MetricChartProps,
  type Choice,
  type Plot,
} from './model'
import { ChartHints } from './parts'
import { Table } from './table'

type Kind = {
  readonly kind: string
  readonly render?: ComponentType<{ plot: Plot }>
  readonly accepts?: (chart: MetricChartProps) => boolean
}

const kinds: readonly Kind[] = [
  { kind: 'bar', render: Bar },
  { kind: 'horizontal_bar', render: HorizontalBar },
  { kind: 'line', render: Line },
  { kind: 'area', render: Area },
  { kind: 'donut', render: Donut, accepts: acceptsDonut },
  { kind: 'indicator', render: Indicator },
  { kind: 'table' },
]

function useSlots(series: MetricChartProps['series']) {
  const [previous, setPrevious] = useState(() => seriesSlots(series, new Map()))
  const next = series.length ? seriesSlots(series, previous) : previous
  if (next !== previous) setPrevious(next)
  return next
}

export function MetricChart(
  chart: MetricChartProps | { placeholder: ReactNode },
) {
  const slots = useSlots('placeholder' in chart ? [] : chart.series)
  const [table, setTable] = useState<boolean | Choice>(false)
  if ('placeholder' in chart) return chart.placeholder
  const { series, categories, labels, onSelect } = chart
  const kind = kinds.find((candidate) => candidate.kind === chart.kind)
  const columns = chartColumns(chart, slots)
  const View =
    kind?.render && kind.accepts?.(chart) !== false && canPlot(chart, columns)
      ? kind.render
      : undefined
  if (!series.length || !categories.length)
    return <p className="text-muted-foreground">{labels.empty}</p>

  function choose({ category, series: index }: Choice) {
    const first = series.findIndex(
      (column, i) => i >= index && column.values.at(category) != null,
    )
    setTable({ category, series: first })
  }
  function pick(choice: Choice, focus: ReturnFocus) {
    if (choice.series >= colors.length) choose(choice)
    else onSelect?.(choice.category, choice.series, focus)
  }

  const plot = { chart, columns, pick, choose }
  const showTable = table !== false
  return (
    <ChartHints>
      <div className="flex min-w-0 flex-col gap-2">
        {View && !showTable ? (
          <View plot={plot} />
        ) : (
          <Table
            chart={chart}
            focus={typeof table === 'object' ? table : undefined}
          />
        )}
        {View && (
          <div className="flex justify-end">
            <Button
              onClick={() => {
                setTable(!showTable)
              }}
            >
              {showTable ? labels.chart : labels.table}
            </Button>
          </div>
        )}
      </div>
    </ChartHints>
  )
}
