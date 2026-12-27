import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import {
  Fragment,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { ChartSurface } from '../chart-frame'
import { position } from '../edge-scroll'
import { useMeasurements, useWidth } from '../use-width'
import { describe, type Plot } from './model'
import { metricAxis, metricTicks } from './scale'
import type { Draw, Drawing } from './shapes'
import { useChartHints, Legend, Name } from './parts'
import { CategoryLabels } from './labels'

// The smallest band gives every bar its own pointer target.
const widths = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const
const target = cva(
  'relative flex cursor-pointer items-stretch justify-center rounded-sm hover:bg-muted-foreground/10',
  {
    variants: {
      count: {
        0: 'w-full flex-col',
        1: 'min-w-14 flex-1',
        2: 'min-w-16 flex-1',
        3: 'min-w-20 flex-1',
        4: 'min-w-28 flex-1',
        5: 'min-w-36 flex-1',
        6: 'min-w-40 flex-1',
        7: 'min-w-48 flex-1',
        8: 'min-w-56 flex-1',
        9: 'min-w-60 flex-1',
      },
    },
  },
)

function openCategory(
  plot: Plot,
  drawing: Drawing | undefined,
  row: number,
  event: MouseEvent<HTMLButtonElement>,
) {
  const { columns, pick, choose } = plot
  const { x, y } = position(event.currentTarget, event.clientX, event.clientY)
  const known = columns.filter((column) => column.values.at(row) != null)
  const [first] = known
  if (!first) return
  const chosen =
    known.length === 1
      ? first.index
      : event.detail === 0
        ? undefined
        : drawing?.hit(row, x, y)
  if (chosen === undefined) choose({ category: row, series: first.index })
  else pick({ category: row, series: chosen }, { current: event.currentTarget })
}

function orientation(horizontal: boolean) {
  return horizontal ? 'vertical' : 'horizontal'
}

function CategoryTargets({
  plot,
  horizontal,
  drawing,
}: {
  plot: Plot
  horizontal: boolean
  drawing: Drawing | undefined
}) {
  const { chart, columns } = plot
  const handle = useChartHints()
  const count = horizontal ? 0 : widths.at(columns.length)
  const [active, setActive] = useState(0)
  const buttons = useRef(new Map<number, HTMLElement>())
  const last = chart.categories.length - 1
  function move(event: KeyboardEvent<HTMLElement>, row: number) {
    const { key } = event
    const before = horizontal ? 'ArrowUp' : 'ArrowLeft'
    const after = horizontal ? 'ArrowDown' : 'ArrowRight'
    const next =
      key === 'Home'
        ? 0
        : key === 'End'
          ? last
          : key === before
            ? Math.max(0, row - 1)
            : key === after
              ? Math.min(last, row + 1)
              : undefined
    if (next === undefined) return
    event.preventDefault()
    buttons.current.get(next)?.focus()
  }
  function bind(row: number, element: HTMLElement | null) {
    if (element) buttons.current.set(row, element)
    else buttons.current.delete(row)
  }
  function activate(row: number, event: MouseEvent<HTMLButtonElement>) {
    if (chart.onSelect) openCategory(plot, drawing, row, event)
  }
  function categoryTarget(_name: string, row: number) {
    const text = describe(chart, columns, row)
    function onFocus(): void {
      setActive(row)
    }
    function onKeyDown(event: KeyboardEvent<HTMLElement>): void {
      move(event, row)
    }
    function onClick(event: MouseEvent<HTMLButtonElement>): void {
      activate(row, event)
    }
    return (
      <Tooltip.Trigger
        key={row}
        handle={handle}
        delay={0}
        payload={text}
        closeOnClick={!!chart.onSelect}
        type="button"
        aria-label={text}
        className={target({ count })}
        ref={(element: HTMLElement | null) => {
          bind(row, element)
        }}
        tabIndex={row === Math.min(active, last) ? 0 : -1}
        onFocus={onFocus}
        onKeyDown={onKeyDown}
        onClick={onClick}
      >
        {horizontal &&
          columns.map((column) => (
            <Fragment key={column.index}>
              <span aria-hidden="true" className="block h-8" />
            </Fragment>
          ))}
      </Tooltip.Trigger>
    )
  }
  return (
    <div
      role="toolbar"
      aria-label={chart.label}
      aria-orientation={orientation(horizontal)}
      className={horizontal ? 'relative flex flex-col' : 'relative flex h-48'}
    >
      {chart.categories.map(categoryTarget)}
    </div>
  )
}

function Tick({ text, horizontal }: { text: string; horizontal: boolean }) {
  return (
    <span
      className={
        horizontal
          ? 'flex w-0 justify-center'
          : 'flex h-0 items-center justify-end'
      }
    >
      <span className={horizontal ? 'flex max-w-8 shrink-0' : 'flex min-w-0'}>
        <Name text={text} />
      </span>
    </span>
  )
}

function ScaleLabels({
  ticks,
  plot,
  horizontal,
}: {
  ticks: readonly number[]
  plot: Plot
  horizontal: boolean
}) {
  return (
    <div
      aria-hidden="true"
      className={
        horizontal
          ? 'flex justify-between text-caption text-muted-foreground tabular-nums'
          : 'flex h-48 max-w-24 flex-col-reverse justify-between text-caption text-muted-foreground tabular-nums'
      }
    >
      {ticks.map((tick) => (
        <Tick
          key={tick}
          text={plot.chart.format(tick)}
          horizontal={horizontal}
        />
      ))}
    </div>
  )
}

function build(
  plot: Plot,
  draw: Draw,
  ticks: readonly number[],
  horizontal: boolean,
  width: number,
  unit: number,
) {
  const count = plot.chart.categories.length
  const height = horizontal ? count * plot.columns.length * unit : unit
  if (width <= 0 || height <= 0) return
  const size = { width, height }
  const axis = metricAxis(ticks, size, horizontal)
  const drawing = draw({ axis, size, count, columns: plot.columns })
  const shapes = [
    { tone: 'grid' as const, d: axis.grid },
    { tone: 'guide' as const, d: axis.origin },
    ...drawing.shapes,
  ]
  return { drawing, shapes }
}

export function Cartesian({
  plot,
  draw,
  horizontal = false,
}: {
  plot: Plot
  draw: Draw
  horizontal?: boolean
}) {
  const { widths: measured, report } = useMeasurements<number>()
  const plotRef = useWidth(0, report)
  const probeRef = useWidth(1, report)
  const ticks = metricTicks(plot.columns)
  const view = build(
    plot,
    draw,
    ticks,
    horizontal,
    measured.get(0) ?? 0,
    measured.get(1) ?? 0,
  )
  const numbers = (
    <ScaleLabels plot={plot} ticks={ticks} horizontal={horizontal} />
  )
  const names = <CategoryLabels plot={plot} horizontal={horizontal} />
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="max-h-96 min-w-0 overflow-auto px-1 py-2">
        <div
          className={horizontal ? 'flex gap-3 pr-5' : 'flex min-w-full gap-2'}
        >
          {horizontal ? names : numbers}
          <div
            className={
              horizontal
                ? 'flex min-w-48 flex-1 flex-col gap-2'
                : 'flex flex-1 flex-col gap-2'
            }
          >
            <div ref={plotRef} className="relative">
              <div className="pointer-events-none invisible absolute inset-0 overflow-hidden">
                <div ref={probeRef} className={horizontal ? 'w-8' : 'w-48'} />
              </div>
              <ChartSurface
                label={plot.chart.label}
                shapes={view?.shapes ?? []}
              />
              <CategoryTargets
                plot={plot}
                horizontal={horizontal}
                drawing={view?.drawing}
              />
            </div>
            {horizontal ? numbers : names}
          </div>
        </div>
      </div>
      <Legend columns={plot.columns} />
    </div>
  )
}
