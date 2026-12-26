import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import { Fragment, useState } from 'react'
import { TooltipPortal } from './tooltip'
import {
  drawTrend,
  ticksFor,
  type DrawnTrend,
  type TrendGuide,
  type TrendLine,
} from './trend-scale'
import { useMeasurements, useWidth } from './use-width'

export type TrendChartProps = {
  // What the whole chart says, for somebody who cannot see it.
  readonly label: string
  readonly points: readonly {
    readonly id: string
    readonly label: string
    // The values of the point in words.
    readonly hint: string
  }[]
  readonly lines: readonly TrendLine[]
  readonly guide?: TrendGuide | undefined
  readonly format: (value: number) => string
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
    },
  },
})
const swatch = cva('w-4 border-t-2', {
  variants: {
    tone: {
      strong: 'border-primary',
      quiet: 'border-muted-foreground',
      guide: 'border-dashed border-border-strong',
    },
  },
})
const plotSlot = 0
const heightSlot = 1

function TrendPath({ line }: { line: DrawnTrend }) {
  const { tone } = line
  return <path d={line.d} data-trend-line={tone} className={paint({ tone })} />
}

function Key({
  tone,
  name,
}: {
  tone: TrendLine['tone'] | 'guide'
  name: string
}) {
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

// Counts over the days. A table with the same numbers belongs beside it.
export function TrendChart({
  label,
  points,
  lines,
  guide,
  format,
}: TrendChartProps) {
  const { widths, report } = useMeasurements<number>()
  const plot = useWidth(plotSlot, report)
  const tall = useWidth(heightSlot, report)
  const [handle] = useState(() => Tooltip.createHandle<string>())
  const ticks = ticksFor(lines, guide)
  const size = {
    width: widths.get(plotSlot) ?? 0,
    height: widths.get(heightSlot) ?? 0,
  }
  const first = points.at(0)
  const last = points.at(-1)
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
            <svg
              role="img"
              aria-label={label}
              className="pointer-events-none absolute inset-0 size-full overflow-visible"
            >
              {drawTrend(size, points.length, ticks, lines, guide).map(
                (line, index) => (
                  <TrendPath key={index} line={line} />
                ),
              )}
            </svg>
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
            <span>{first?.label}</span>
            {last !== first && <span>{last?.label}</span>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
        {lines.map(({ id, name, tone }) => (
          <Fragment key={id}>
            <Key tone={tone} name={name} />
          </Fragment>
        ))}
        {guide && <Key tone="guide" name={guide.name} />}
      </div>
      <Tooltip.Root handle={handle}>
        {({ payload }) =>
          payload === undefined ? null : <TooltipPortal content={payload} />
        }
      </Tooltip.Root>
    </div>
  )
}
