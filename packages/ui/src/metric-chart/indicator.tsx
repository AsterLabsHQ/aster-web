import { Fragment } from 'react'
import { choiceLabel, Name, NumberAction, numberPicker } from './parts'
import { valueText, type Column, type Plot } from './model'

function IndicatorValue({
  plot,
  category,
  column,
}: {
  plot: Plot
  category: number
  column: Column
}) {
  const { chart, columns } = plot
  const text = valueText(chart, column, category)
  return (
    <div className="flex max-w-full flex-col items-center gap-1">
      {columns.length > 1 && <Name text={column.name} />}
      <span className="max-w-full text-display tabular-nums">
        <NumberAction
          label={choiceLabel(chart, category, column.name, text)}
          choose={numberPicker(plot, column, category)}
        >
          <span className="truncate">{text}</span>
        </NumberAction>
      </span>
    </div>
  )
}

export function Indicator({ plot }: { plot: Plot }) {
  const { chart, columns } = plot
  return (
    <div className="flex min-h-48 flex-wrap items-center justify-center gap-4">
      {chart.categories.map((name, category) => (
        <Fragment key={category}>
          <div className="flex min-w-0 flex-col items-center gap-1">
            <Name text={name} />
            {columns.map((column) => (
              <IndicatorValue
                key={column.index}
                plot={plot}
                category={category}
                column={column}
              />
            ))}
          </div>
        </Fragment>
      ))}
    </div>
  )
}
