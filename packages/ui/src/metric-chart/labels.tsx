import { Fragment } from 'react'
import { ChartSwatch } from '../chart-frame'
import { choiceLabel, Name, NumberAction, numberPicker } from './parts'
import { valueText, type Plot } from './model'

function Values({
  plot,
  category,
  horizontal,
}: {
  plot: Plot
  category: number
  horizontal: boolean
}) {
  const { chart, columns } = plot
  return columns.map((column) => {
    const text = valueText(chart, column, category)
    return (
      <Fragment key={column.index}>
        <span
          className={
            horizontal
              ? 'flex h-8 max-w-full items-center justify-end'
              : 'flex min-h-6 max-w-full items-center justify-center'
          }
        >
          {chart.showValues === true && (
            <NumberAction
              label={choiceLabel(chart, category, column.name, text)}
              choose={numberPicker(plot, column, category)}
            >
              {columns.length > 1 && <ChartSwatch color={column.color} />}
              <span className="truncate text-foreground tabular-nums">
                {text}
              </span>
            </NumberAction>
          )}
        </span>
      </Fragment>
    )
  })
}

export function CategoryLabels({
  plot,
  horizontal,
}: {
  plot: Plot
  horizontal: boolean
}) {
  return (
    <div
      className={
        horizontal
          ? 'flex w-28 shrink-0 flex-col text-caption text-muted-foreground'
          : 'flex text-caption text-muted-foreground'
      }
    >
      {plot.chart.categories.map((name, category) => (
        <Fragment key={category}>
          <div
            className={
              horizontal
                ? 'flex items-center justify-between gap-1'
                : 'flex min-w-0 flex-1 flex-col items-center px-1'
            }
          >
            <span className="flex max-w-full min-w-0">
              <Name text={name} />
            </span>
            {(horizontal || plot.chart.showValues === true) && (
              <span className="flex max-w-full min-w-0 flex-col">
                <Values
                  plot={plot}
                  category={category}
                  horizontal={horizontal}
                />
              </span>
            )}
          </div>
        </Fragment>
      ))}
    </div>
  )
}
