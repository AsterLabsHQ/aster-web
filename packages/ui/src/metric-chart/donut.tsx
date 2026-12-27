import { Tooltip } from '@base-ui/react/tooltip'
import { useState, type MouseEvent } from 'react'
import { ChartSurface, ChartSwatch } from '../chart-frame'
import { position } from '../edge-scroll'
import type { ReturnFocus } from '../opening'
import { useWidth, useMeasurements } from '../use-width'
import { otherColor, type Plot } from './model'
import { NumberAction, useChartHints } from './parts'
import { portions, ring, type Part } from './portions'

export function acceptsDonut(chart: Plot['chart']) {
  return portions(chart).length > 0
}

function SliceName({ part, chart }: { part: Part; chart: Plot['chart'] }) {
  return (
    <>
      <ChartSwatch color={part.color} />
      <span className="max-w-36 truncate">{part.name}</span>{' '}
      {chart.showValues === true && (
        <span className="truncate text-foreground tabular-nums">
          {chart.format(part.value)}
        </span>
      )}
    </>
  )
}

// Without a drill action, the key can instead disclose its full name and number.
function SliceDetail({
  part,
  chart,
  label,
  hint,
}: {
  part: Part
  chart: Plot['chart']
  label: string
  hint: string
}) {
  const [expanded, setExpanded] = useState(false)
  const handle = useChartHints()
  function toggle(): void {
    setExpanded(!expanded)
  }
  return (
    <Tooltip.Trigger
      type="button"
      handle={handle}
      payload={hint}
      aria-label={expanded ? hint : label}
      aria-expanded={expanded}
      onClick={toggle}
      className="inline-flex min-h-6 max-w-full min-w-6 cursor-pointer items-center gap-1 rounded-sm px-1 text-left hover:bg-accent"
    >
      {expanded ? (
        <>
          <ChartSwatch color={part.color} />
          <span className="wrap-anywhere text-foreground tabular-nums">
            {hint}
          </span>
        </>
      ) : (
        <SliceName part={part} chart={chart} />
      )}
    </Tooltip.Trigger>
  )
}

export function Donut({ plot }: { plot: Plot }) {
  const { chart, choose, pick } = plot
  const parts = portions(chart)
  const { widths, report } = useMeasurements<number>()
  const measure = useWidth(0, report)
  const width = widths.get(0) ?? 0
  const shape = ring(parts, width)
  const [row, setRow] = useState<number>()
  const handle = useChartHints()
  const active = parts.find((part) => part.row === row)
  function hint(part: Part) {
    return [part.name, chart.format(part.value)].join(' · ')
  }
  function name(part: Part) {
    return [part.name, chart.format(part.value)].join(' ')
  }
  function target(event: MouseEvent<HTMLElement>) {
    const { x, y } = position(event.currentTarget, event.clientX, event.clientY)
    return shape.at(x, y)
  }
  function open(part: Part, focus: ReturnFocus) {
    const cell = { category: part.row, series: 0 }
    if (part.color === otherColor) choose(cell)
    else pick(cell, focus)
  }
  function click(event: MouseEvent<HTMLButtonElement>) {
    const part = target(event)
    if (part) open(part, { current: event.currentTarget })
  }
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-center gap-3">
      <div
        ref={measure}
        onPointerMove={(event) => {
          setRow(target(event)?.row)
        }}
        data-metric-ring=""
        className="group relative w-48 max-w-full"
      >
        <ChartSurface
          label={chart.label}
          shapes={width > 0 ? shape.shapes : []}
        />
        {chart.onSelect ? (
          <Tooltip.Trigger
            handle={handle}
            payload={active && hint(active)}
            delay={0}
            aria-label={active ? hint(active) : chart.label}
            tabIndex={-1}
            type="button"
            onClick={click}
            className="absolute inset-0 size-full cursor-pointer rounded-sm"
          />
        ) : (
          active && (
            <span
              aria-hidden="true"
              className="pointer-events-none invisible absolute inset-0 flex flex-col items-center justify-center gap-1 text-caption group-hover:visible"
            >
              <span className="max-w-1/2 truncate text-muted-foreground">
                {active.name}
              </span>
              <span className="max-w-1/2 truncate text-foreground tabular-nums">
                {chart.format(active.value)}
              </span>
            </span>
          )
        )}
      </div>
      <div className="flex min-w-0 flex-col items-start gap-1 text-caption text-muted-foreground">
        {parts.map((part) =>
          chart.onSelect ? (
            <NumberAction
              key={part.row}
              label={name(part)}
              hint={hint(part)}
              choose={(focus) => {
                open(part, focus)
              }}
            >
              <SliceName part={part} chart={chart} />
            </NumberAction>
          ) : (
            <SliceDetail
              key={part.row}
              part={part}
              chart={chart}
              label={name(part)}
              hint={hint(part)}
            />
          ),
        )}
      </div>
    </div>
  )
}
