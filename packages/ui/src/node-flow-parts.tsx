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
  type ReactNode,
} from 'react'
import { useWidth, useMeasurements } from './use-width'
import { StatusDot } from './badge'
import { Tabs } from './tabs'
import { TooltipPortal } from './tooltip'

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

// Only replacements of the keyed child get a starting style.
function useChanged(value: string) {
  const [initial, setInitial] = useState<string | null>(value)
  if (initial !== null && initial !== value) setInitial(null)
  return initial === null
}

export function FlowFrame({
  label,
  value,
  onValueChange,
  panel,
  children,
}: {
  label: string
  value: string
  onValueChange: (value: string) => void
  children: ReactNode
  panel: ReactNode
}) {
  const { widths, report } = useMeasurements<number>()
  const watch = useWidth(0, report)
  const width = widths.get(0) ?? 0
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
                {children}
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

export function FlowColumn({
  children,
  lines,
}: {
  children: ReactNode
  lines: ReactNode
}) {
  return (
    <div className="flex shrink-0">
      <div className="flex flex-col justify-center">{children}</div>
      {lines !== undefined && (
        <div aria-hidden="true" className="pointer-events-none relative w-7">
          {lines}
        </div>
      )}
    </div>
  )
}

// Two steps per row let odd and even columns share a center.
function steps(count: number) {
  const parts: ReactNode[] = []
  for (const size of [64, 16, 4, 1]) {
    while (count >= size) {
      parts.push(
        <Fragment key={count}>
          <span data-flow-step={size} />
        </Fragment>,
      )
      count -= size
    }
  }
  return parts
}

export function FlowLine({
  dashed,
  track,
  from,
  to,
}: { dashed: boolean; track?: number | undefined } & (
  { from: number; to: number } | { from?: never; to?: never }
)) {
  if (from === undefined)
    return (
      <div aria-hidden="true" className="flex h-8.5 items-center">
        <span data-flow-stroke="straight" data-dashed={dashed} />
      </div>
    )
  const direction = from === to ? 'straight' : from < to ? 'down' : 'up'
  return (
    <div className="absolute inset-0">
      {steps(Math.min(from, to))}
      <span
        data-flow-stroke={direction}
        data-track={track}
        data-dashed={dashed}
      >
        {steps(Math.abs(to - from))}
      </span>
    </div>
  )
}
