import { cva } from 'class-variance-authority'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  Fragment,
  createContext,
  useState,
  useContext,
  type ReactNode,
} from 'react'
import { ChartLabel, ChartSwatch } from '../chart-frame'
import { TooltipPortal } from '../tooltip'
import { useRequestedFocus } from '../form-control'
import type { ReturnFocus } from '../opening'
import type { Column, MetricChartProps, Plot } from './model'

const Hints = createContext<ReturnType<
  typeof Tooltip.createHandle<string>
> | null>(null)

export function ChartHints({ children }: { children: ReactNode }) {
  const [handle] = useState(() => Tooltip.createHandle<string>())
  return (
    <Hints.Provider value={handle}>
      {children}
      <Tooltip.Root handle={handle}>
        {({ payload }) =>
          payload === undefined ? null : <TooltipPortal content={payload} />
        }
      </Tooltip.Root>
    </Hints.Provider>
  )
}

export function useChartHints() {
  const handle = useContext(Hints)
  if (!handle) throw Error('CHART_HINTS_REQUIRED')
  return handle
}

export function Name({ text }: { text: string }) {
  const handle = useChartHints()
  return <ChartLabel text={text} handle={handle} />
}

export function Legend({ columns }: { columns: readonly Column[] }) {
  if (columns.length < 2) return null
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-muted-foreground">
      {columns.map(({ index, name, color }) => (
        <Fragment key={index}>
          <span className="inline-flex min-w-0 items-center gap-2">
            <ChartSwatch color={color} />
            <Name text={name} />
          </span>
        </Fragment>
      ))}
    </div>
  )
}

// In a column of numbers the digits end where those of the other rows end.
const numberAction = cva(
  'inline-flex min-h-6 max-w-full min-w-6 cursor-pointer items-center gap-1 rounded-sm px-1 whitespace-nowrap hover:bg-accent',
  {
    variants: {
      column: { true: '-mr-1 justify-end', false: 'justify-center' },
    },
  },
)

// The name holds the visible text word for word, the hint can say more.
export function NumberAction({
  label,
  hint = label,
  children,
  column = false,
  focusRequest,
  choose,
}: {
  label: string
  hint?: string
  children: ReactNode
  column?: boolean
  focusRequest?: object | undefined
  choose: ((focus: ReturnFocus) => void) | undefined
}) {
  const ref = useRequestedFocus<HTMLButtonElement>(focusRequest)
  const handle = useChartHints()
  function selectNumber(): void {
    choose?.(ref)
  }
  if (!choose)
    return (
      <span className="inline-flex max-w-full items-center gap-1 whitespace-nowrap">
        {children}
      </span>
    )
  return (
    <Tooltip.Trigger
      handle={handle}
      payload={hint}
      type="button"
      ref={ref}
      aria-label={label}
      onClick={selectNumber}
      className={numberAction({ column })}
    >
      {children}
    </Tooltip.Trigger>
  )
}

export function choiceLabel(
  chart: MetricChartProps,
  row: number,
  name: string,
  text: string,
) {
  return [chart.categories.at(row), name, text].join(' · ')
}

export function numberPicker(plot: Plot, column: Column, category: number) {
  if (!plot.chart.onSelect || column.values.at(category) == null) return
  return (focus: ReturnFocus) => {
    plot.pick({ category, series: column.index }, focus)
  }
}
