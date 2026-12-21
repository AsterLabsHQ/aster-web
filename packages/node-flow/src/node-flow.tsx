import type { OptionHue } from '@aster/tokens'
import type { ReactNode } from 'react'
import {
  FlowFrame,
  FlowTab,
  type FlowNodeData,
  type FlowSegment,
} from '@aster/ui'
import { layout, tracks, type Column, type Slot, type FlowEdge } from './layout'

export type FlowNode = {
  readonly id: string
  readonly name: string
  readonly state: FlowNodeData['state']
  readonly stateText: string
  readonly hue?: OptionHue
  readonly late?: boolean
  readonly milestone?: boolean
}
export type NodeFlowProps = {
  readonly label: string
  readonly nodes: readonly FlowNode[]
  readonly edges: readonly FlowEdge[]
  readonly value: string
  readonly onValueChange: (id: string) => void
  readonly follows: (names: readonly string[]) => string
  readonly children: ReactNode
}

export function NodeFlow({
  label,
  nodes,
  edges,
  value,
  onValueChange,
  follows,
  children,
}: NodeFlowProps) {
  const columns = layout(nodes, edges)
  const index = new Map(nodes.map((node) => [node.id, node]))
  function get(id: string) {
    const node = index.get(id)
    if (!node) throw Error('FLOW_UNKNOWN_NODE')
    return node
  }
  get(value)
  function description(id: string) {
    const inputs = predecessors.get(id)
    return (
      inputs &&
      follows(
        nodes.filter((node) => inputs.has(node.id)).map((node) => node.name),
      )
    )
  }
  function slotView(slot: Slot) {
    if ('edge' in slot) return null
    return (
      <FlowTab
        key={slot.id}
        node={get(slot.id)}
        description={description(slot.id)}
      />
    )
  }
  function skipped({ from, to }: FlowEdge) {
    return get(from).state === 'skipped' || get(to).state === 'skipped'
  }
  const predecessors = new Map<string, Set<string>>()
  for (const { from, to } of edges) {
    const inputs = predecessors.get(to) ?? new Set<string>()
    inputs.add(from)
    predecessors.set(to, inputs)
  }
  return (
    <FlowFrame
      label={label}
      value={value}
      onValueChange={onValueChange}
      panel={children}
      columns={columns.map(({ slots }) => slots.map(slotView))}
      lines={connections(columns, skipped)}
    />
  )
}

function connections(
  columns: readonly Column[],
  skipped: (edge: FlowEdge) => boolean,
) {
  const height = Math.max(...columns.map((column) => column.slots.length))
  const routes = new Map<FlowEdge, FlowSegment[]>()
  for (const [column, { slots, lines }] of columns.entries()) {
    const next = columns.at(column + 1)
    if (!next) break
    const bends = tracks(lines, slots.length, next.slots.length)
    for (const [index, { from, to, edge }] of lines.entries()) {
      const segments = routes.get(edge) ?? []
      segments.push({
        column,
        track: bends.at(index) ?? 0,
        from: height - slots.length + 2 * from + 1,
        to: height - next.slots.length + 2 * to + 1,
      })
      routes.set(edge, segments)
    }
  }
  return Array.from(routes, ([edge, segments]) => ({
    dashed: skipped(edge),
    segments,
  }))
}
