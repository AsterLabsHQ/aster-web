import type { ReturnFocus } from '../opening'
import { NumberTable } from '../plain-table'
import { Name, NumberAction, choiceLabel } from './parts'
import type { Choice, MetricChartProps, MetricSeries } from './model'

type TableProps = {
  chart: MetricChartProps
  focus?: Choice | undefined
}

function NumberCell({
  chart,
  focus,
  column,
  category,
  series,
}: TableProps & Choice & { column: MetricSeries }) {
  const { labels, onSelect } = chart
  const value = column.values.at(category)
  const text =
    column.exact?.at(category) ?? (value == null ? null : chart.format(value))
  if (text == null) return labels.missing
  const request =
    focus?.category === category && focus.series === series ? focus : undefined
  function selectCell(target: ReturnFocus): void {
    onSelect?.(category, series, target)
  }
  return (
    <NumberAction
      column
      label={choiceLabel(chart, category, column.name, text)}
      focusRequest={request}
      choose={onSelect && selectCell}
    >
      {text}
    </NumberAction>
  )
}

export function Table({ chart, focus }: TableProps) {
  const { label, categories, series, labels } = chart
  const headers = [
    { id: -1, name: <Name text={labels.category} /> },
    ...series.map(({ name }, index) => ({
      id: index,
      name: <Name text={name} />,
    })),
  ]
  const rows = categories.map((name, category) => ({
    id: category,
    cells: [
      <Name key={-1} text={name} />,
      ...series.map((column, index) => (
        <NumberCell
          key={index}
          chart={chart}
          focus={focus}
          category={category}
          series={index}
          column={column}
        />
      )),
    ],
  }))
  return (
    <div className="max-h-80 min-w-0 overflow-auto">
      <NumberTable label={label} columns={headers} rows={rows} />
    </div>
  )
}
