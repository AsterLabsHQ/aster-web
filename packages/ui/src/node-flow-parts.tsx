import type { OptionHue } from '@aster/tokens'
import { Check, Minus, Clock } from '@aster/ui/icons'
import { ScrollArea } from '@base-ui/react/scroll-area'
import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import {
  Fragment,
  createContext,
  useContext,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react'
import { useWidth, useMeasurements } from './use-width'
import { StatusDot } from './badge'
import { Tabs } from './tabs'
import { TooltipPortal } from './tooltip'
import { useChanged } from './use-changed'

export type FlowNodeData = {
  readonly id: string
  readonly name: string
  readonly state: 'pending' | 'waiting' | 'active' | 'completed' | 'skipped'
  readonly stateText: string
  readonly hue?: OptionHue
  readonly late?: boolean
  readonly milestone?: boolean
}

type FlowControls = readonly [
  value: string,
  width: number,
  restore: boolean,
  center: (tab: HTMLButtonElement) => void,
]
const FlowContext = createContext<FlowControls | null>(null)

export type FlowSegment = {
  readonly column: number
  readonly track: number
  readonly from: number
  readonly to: number
}
type Line = {
  readonly dashed: boolean
  readonly segments: readonly FlowSegment[]
}
type Rows = readonly (ReactElement | null)[]
// Nonnegative slots belong to columns.
const frameSlot = -1
const rowSlot = -2
const gapSlot = -3
const radiusSlot = -4
const strokeSlot = -5
const trackSlot = -6

export function FlowFrame({
  label,
  value,
  onValueChange,
  panel,
  columns,
  lines,
}: {
  label: string
  value: string
  onValueChange: (value: string) => void
  columns: readonly Rows[]
  lines: readonly Line[]
  panel: ReactNode
}) {
  const { widths, report } = useMeasurements<number>()
  const watch = useWidth(frameSlot, report)
  const width = widths.get(frameSlot) ?? 0
  const row = useWidth(rowSlot, report)
  const gap = useWidth(gapSlot, report)
  const radius = useWidth(radiusSlot, report)
  const stroke = useWidth(strokeSlot, report)
  const track = useWidth(trackSlot, report)
  const viewport = useRef<HTMLDivElement>(null)
  function reveal(tab: HTMLButtonElement) {
    const view = viewport.current
    if (!view) return
    const item = tab.getBoundingClientRect()
    const frame = view.getBoundingClientRect()
    // Some engines truncate fractional scroll distances.
    view.scrollBy(
      Math.round((item.left + item.right - frame.left - frame.right) / 2),
      0,
    )
  }
  const changed = useChanged(value)
  const [focused, setFocused] = useState<string>()
  function change(next: string | null) {
    if (next !== null) onValueChange(next)
  }
  function enter() {
    setFocused(value)
  }
  function leave() {
    setFocused(undefined)
  }
  const restore = focused !== undefined && focused !== value

  return (
    <Tabs value={value} onValueChange={change}>
      <ScrollArea.Root
        data-flow-frame=""
        className="min-w-0 rounded-md border border-border-subtle bg-sunken"
      >
        <ScrollArea.Viewport
          ref={viewport}
          tabIndex={-1}
          data-flow-viewport=""
          className="rounded-md"
        >
          <ScrollArea.Content>
            <BaseTabs.List
              ref={watch}
              onFocusCapture={leave}
              aria-label={label}
              className="flex w-max px-3 py-2"
            >
              <FlowContext.Provider value={[value, width, restore, reveal]}>
                <div className="relative flex gap-7">
                  <div
                    aria-hidden="true"
                    className="invisible absolute size-0 overflow-hidden"
                  >
                    <div ref={row} className="w-8.5" />
                    <div ref={gap} className="w-7" />
                    <div ref={radius} data-flow-radius="" />
                    <div ref={stroke} className="w-px" />
                    <div ref={track} data-flow-track="" />
                  </div>
                  <svg
                    aria-hidden="true"
                    data-flow-links=""
                    className="pointer-events-none absolute inset-0 h-full w-full fill-none stroke-border-strong stroke-1"
                  >
                    {paths(lines, columns.length, widths).map((line, index) => (
                      <DependencyPath key={index} line={line} />
                    ))}
                  </svg>
                  {columns.map((rows, index) => (
                    <FlowColumn
                      key={index}
                      rows={rows}
                      index={index}
                      report={report}
                    />
                  ))}
                </div>
              </FlowContext.Provider>
            </BaseTabs.List>
          </ScrollArea.Content>
        </ScrollArea.Viewport>
      </ScrollArea.Root>
      <BaseTabs.Panel
        value={value}
        onFocusCapture={enter}
        onBlurCapture={leave}
        className="mt-3 min-w-0"
      >
        <Fragment key={value}>
          <div data-flow-panel={changed}>{panel}</div>
        </Fragment>
      </BaseTabs.Panel>
    </Tabs>
  )
}

const pill = cva(
  'relative flex h-6.5 w-full min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border bg-card px-3 text-caption data-active:border-selected-foreground data-active:bg-selected motion-safe:transition-colors motion-safe:duration-base',
  {
    variants: {
      state: {
        pending: 'border-border-strong text-muted-foreground',
        waiting: 'border-border-strong text-muted-foreground',
        active: 'border-primary font-medium text-foreground',
        completed: 'border-border-strong text-foreground',
        skipped: 'border-dashed border-border-strong text-muted-foreground',
      },
    },
  },
)

function markHue(node: FlowNodeData) {
  return node.state === 'active' ? (node.hue ?? 'gray') : 'gray'
}
function Mark({ node }: { node: FlowNodeData }) {
  switch (node.state) {
    case 'completed':
      return (
        <span
          className={
            node.late === true ? 'text-warning-text' : 'text-success-text'
          }
        >
          <Check size="xs" />
        </span>
      )
    case 'skipped':
      return <Minus size="xs" />
    case 'waiting':
      return <Clock size="xs" />
    case 'active':
    case 'pending':
      return (
        <span data-flow-diamond={node.milestone} className="flex">
          <StatusDot hue={markHue(node)} />
        </span>
      )
  }
}

export function FlowTab({
  node,
  description,
}: {
  node: FlowNodeData
  description: string | undefined
}) {
  const { state } = node
  const tab = useRef<HTMLButtonElement>(null)
  const context = useContext(FlowContext)
  if (!context) throw Error('FLOW_FRAME_REQUIRED')
  const [value, width, restore, center] = context
  const selected = value === node.id
  const changed = useChanged(state)
  const id = useId()
  function reveal() {
    if (tab.current) center(tab.current)
  }
  const centerSelected = useEffectEvent(reveal)
  useLayoutEffect(() => {
    if (!selected) return
    if (restore) tab.current?.focus()
    else centerSelected()
  }, [selected, restore, width])
  return (
    <div className="flex h-8.5 max-w-40 items-center">
      <Tooltip.Root>
        <Tooltip.Trigger
          render={
            <BaseTabs.Tab
              ref={tab}
              value={node.id}
              data-flow-state={node.state}
              className={pill({ state })}
              onFocus={reveal}
              aria-describedby={description === undefined ? undefined : id}
            />
          }
        >
          <Fragment key={state}>
            <span
              data-flow-mark={changed}
              className="flex size-3 shrink-0 items-center justify-center"
            >
              <Mark node={node} />
            </span>
          </Fragment>
          <span className="grid min-w-0">
            <span className="col-start-1 row-start-1 truncate">
              {node.name}
            </span>
            <span
              aria-hidden="true"
              className="invisible col-start-1 row-start-1 truncate font-medium"
            >
              {node.name}
            </span>
          </span>
          <span className="sr-only">{node.stateText}</span>
        </Tooltip.Trigger>
        <TooltipPortal content={[node.name, node.stateText].join(' ')} />
      </Tooltip.Root>
      {description !== undefined && (
        <span id={id} className="hidden">
          {description}
        </span>
      )}
    </div>
  )
}

function FlowColumn({
  rows,
  index,
  report,
}: {
  rows: Rows
  index: number
  report: (slot: number, width: number) => void
}) {
  const measure = useWidth(index, report)
  const children: ReactNode[] = []
  let space = 0
  for (const row of rows) {
    if (row === null) space++
    else {
      children.push(steps(space), row)
      space = 0
    }
  }
  return (
    <div ref={measure} className="flex shrink-0 flex-col justify-center">
      {children}
      {steps(space)}
    </div>
  )
}

// Reserve consecutive empty rows together, independent of the number of lines.
function steps(count: number) {
  const parts: ReactNode[] = []
  for (const size of [64, 16, 4, 1]) {
    while (count >= size) {
      parts.push(
        <Fragment key={count}>
          <span aria-hidden="true" data-flow-step={size} />
        </Fragment>,
      )
      count -= size
    }
  }
  return parts
}

function DependencyPath({ line }: { line: { d: string; dashed: boolean } }) {
  return <path d={line.d} data-flow-dashed={line.dashed} />
}

function paths(
  lines: readonly Line[],
  count: number,
  widths: ReadonlyMap<number, number>,
) {
  const gap = widths.get(gapSlot) ?? 0
  const row = widths.get(rowSlot) ?? 0
  const radius = widths.get(radiusSlot) ?? 0
  const stroke = widths.get(strokeSlot) ?? 0
  const spacing = widths.get(trackSlot) ?? 0
  if (Math.min(gap, row, radius, stroke, spacing) <= 0) return []
  const ends = new Map<number, number>()
  let x = 0
  for (let column = 0; column < count; column++) {
    const width = widths.get(column)
    if (width === undefined || width <= 0) return []
    x += width
    ends.set(column, x)
    x += gap
  }

  // Center the stroke half a pixel inside the outside edge of each turn.
  const half = stroke / 2
  const r = radius - half
  return lines.map(({ segments, dashed }) => {
    const path: (string | number)[] = []
    for (const { column, from, to, track } of segments) {
      const start = ends.get(column)
      if (start === undefined) throw Error('FLOW_MISSING_COLUMN')
      const y = (row * from) / 2 + half
      const target = (row * to) / 2 + half
      if (path.length === 0) path.push('M', start, y)
      if (from !== to) {
        const bend = start + gap / 2 + track * spacing - half
        const down = from < to
        const dy = down ? r : -r
        path.push('H', bend - r, 'a', r, r, 0, 0, down ? 1 : 0, r, dy)
        path.push('V', target - dy, 'a', r, r, 0, 0, down ? 0 : 1, r, dy)
      }
      path.push('H', start + gap)
    }
    return { d: path.join(' '), dashed }
  })
}
