import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import { Fragment, useState } from 'react'
import type { ChartKey, Drawn, PlotSize } from './chart-shapes'
import { TooltipPortal } from './tooltip'
import { useMeasurements, useWidth } from './use-width'

export type ChartPoint = {
  readonly id: string
  readonly label: string
  // The values of the point in words.
  readonly hint: string
}
export type ChartFrameProps = {
  // What the whole chart says, for somebody who cannot see it.
  readonly label: string
  readonly points: readonly ChartPoint[]
  // The marks of the axis, from nothing upwards.
  readonly ticks: readonly number[]
  readonly format: (value: number) => string
  readonly keys: readonly ChartKey[]
  // Everything to draw, the shapes that stand out last.
  readonly draw: (size: PlotSize) => readonly Drawn[]
}

const paint = cva('', {
  variants: {
    tone: {
      strong: 'fill-none stroke-primary stroke-2',
      quiet: 'fill-none stroke-muted-foreground stroke-2',
      guide: 'fill-none stroke-border-strong stroke-1',
      grid: 'fill-none stroke-border-subtle stroke-1',
      end: 'fill-primary stroke-card stroke-2',
      area: 'fill-primary/10',
      bar: 'fill-primary',
      over: 'fill-destructive',
      limit: 'fill-none stroke-muted-foreground stroke-2',
    },
  },
})
const swatch = cva('', {
  variants: {
    tone: {
      strong: 'w-4 border-t-2 border-primary',
      quiet: 'w-4 border-t-2 border-muted-foreground',
      guide: 'w-4 border-t-2 border-dashed border-border-strong',
      bar: 'size-2 rounded-xs bg-primary',
      over: 'size-2 rounded-xs bg-destructive',
      limit: 'w-4 border-t-2 border-muted-foreground',
    },
  },
})
const plotSlot = 0
const heightSlot = 1
// So many names fit below their points on a phone.
const mostNames = 7

export type ChartInk = {
  readonly d: string
  readonly color: number
  readonly mark: 'solid' | 'line' | 'area' | 'slice' | 'point'
}

const slots = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const
const colored = cva('', {
  variants: {
    color: {
      0: 'text-chart-1',
      1: 'text-chart-2',
      2: 'text-chart-3',
      3: 'text-chart-4',
      4: 'text-chart-5',
      5: 'text-chart-6',
      6: 'text-chart-7',
      7: 'text-chart-8',
      8: 'text-option-gray',
    },
    mark: {
      solid: '',
      line: 'fill-none stroke-2',
      area: 'opacity-10',
      slice: 'stroke-card stroke-2',
      point: 'stroke-card stroke-1',
      key: 'size-2 shrink-0 rounded-xs bg-current',
    },
  },
})

export function ChartSwatch({ color: index }: { color: number }) {
  const color = slots.at(index)
  return <span aria-hidden="true" className={colored({ color, mark: 'key' })} />
}

function ChartPath({ line }: { line: Drawn | ChartInk }) {
  if ('mark' in line) {
    const { mark } = line
    const color = slots.at(line.color)
    return (
      <path
        d={line.d}
        data-metric-mark={mark}
        data-slot={color}
        className={colored({ color, mark })}
      />
    )
  }
  const { tone } = line
  return <path d={line.d} data-trend-line={tone} className={paint({ tone })} />
}

export function ChartSurface({
  label,
  shapes,
}: {
  label: string
  shapes: readonly (Drawn | ChartInk)[]
}) {
  return (
    <svg
      role="img"
      aria-label={label}
      className="pointer-events-none absolute inset-0 size-full overflow-visible"
    >
      {shapes.map((shape, index) => (
        <ChartPath key={index} line={shape} />
      ))}
    </svg>
  )
}

function Key({ tone, name }: ChartKey) {
  return (
    <span className="inline-flex items-center gap-2">
      <span className={swatch({ tone })} />
      {name}
    </span>
  )
}

function Tick({ text }: { text: string }) {
  return <span className="flex h-0 items-center justify-end">{text}</span>
}

function Name({ text }: { text: string }) {
  return <span className="min-w-0 flex-1 truncate text-center">{text}</span>
}

export function ChartLabel({
  text,
  handle,
}: {
  text: string
  handle: ReturnType<typeof Tooltip.createHandle<string>>
}) {
  return (
    <Tooltip.Trigger
      handle={handle}
      payload={text}
      render={<span />}
      tabIndex={-1}
      className="inline-block max-w-48 min-w-0 truncate align-bottom"
    >
      {text}
    </Tooltip.Trigger>
  )
}

function Names({ points }: { points: readonly ChartPoint[] }) {
  const first = points.at(0)
  const last = points.at(-1)
  if (points.length <= mostNames)
    return points.map(({ id, label }) => <Name key={id} text={label} />)
  return (
    <>
      <span>{first?.label}</span>
      <span>{last?.label}</span>
    </>
  )
}

// The axis, the days and the legend of a chart. A table with the same numbers belongs beside it.
export function ChartFrame({
  label,
  points,
  ticks,
  format,
  keys,
  draw,
}: ChartFrameProps) {
  const { widths, report } = useMeasurements<number>()
  const plot = useWidth(plotSlot, report)
  const tall = useWidth(heightSlot, report)
  const [handle] = useState(() => Tooltip.createHandle<string>())
  const size = {
    width: widths.get(plotSlot) ?? 0,
    height: widths.get(heightSlot) ?? 0,
  }
  // Without a size there is no place yet.
  const shapes = size.width === 0 || size.height === 0 ? [] : draw(size)
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 gap-2">
        <div
          aria-hidden="true"
          className="flex h-48 shrink-0 flex-col-reverse justify-between text-right text-caption text-muted-foreground tabular-nums"
        >
          {ticks.map((tick) => (
            <Tick key={tick} text={format(tick)} />
          ))}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div ref={plot} className="relative h-48 min-w-0">
            <div
              ref={tall}
              className="pointer-events-none invisible absolute w-48"
            />
            <ChartSurface label={label} shapes={shapes} />
            <div aria-hidden="true" className="absolute inset-0 flex">
              {points.map(({ id, hint }) => (
                <Tooltip.Trigger
                  key={id}
                  handle={handle}
                  payload={hint}
                  delay={0}
                  render={<span />}
                  tabIndex={-1}
                  className="group flex h-full min-w-0 flex-1 justify-center"
                >
                  <span className="w-px bg-transparent group-hover:bg-border-strong" />
                </Tooltip.Trigger>
              ))}
            </div>
          </div>
          <div
            aria-hidden="true"
            className="flex justify-between text-caption text-muted-foreground tabular-nums"
          >
            <Names points={points} />
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
        {keys.map(({ name, tone }) => (
          <Fragment key={name}>
            <Key tone={tone} name={name} />
          </Fragment>
        ))}
      </div>
      <Tooltip.Root handle={handle}>
        {({ payload }) =>
          payload === undefined ? null : <TooltipPortal content={payload} />
        }
      </Tooltip.Root>
    </div>
  )
}
