import type { OptionHue } from '@aster/tokens'
import type { ReactNode } from 'react'
import {
  FlowFrame,
  FlowColumn,
  FlowTab,
  FlowLine,
  type FlowNodeData,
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
  const height = Math.max(...columns.map((column) => column.slots.length))
  const index = new Map(nodes.map((node) => [node.id, node]))
  function get(id: string) {
    const node = index.get(id)
    if (!node) throw Error('FLOW_UNKNOWN_NODE')
    return node
  }
  get(value)
  function description(id: string) {
    const names = predecessors.get(id)
    return names && follows(names)
  }
  function slotView(slot: Slot, row: number) {
    if ('edge' in slot)
      return <FlowLine key={row} dashed={skipped(slot.edge)} />
    // A numeric id must stay distinct from a line's row key.
    return (
      <FlowTab
        key={JSON.stringify(slot.id)}
        node={get(slot.id)}
        description={description(slot.id)}
      />
    )
  }
  function skipped({ from, to }: FlowEdge) {
    return get(from).state === 'skipped' || get(to).state === 'skipped'
  }
  const predecessors = new Map<string, string[]>()
  for (const { from, to } of edges) {
    const names = predecessors.get(to) ?? []
    names.push(get(from).name)
    predecessors.set(to, names)
  }
  function columnView({ slots, lines }: Column, column: number) {
    const next = columns.at(column + 1)
    const bends = tracks(lines, slots.length, next?.slots.length ?? 0)
    return (
      <FlowColumn
        key={column}
        lines={
          next &&
          lines.map(({ from, to, edge }, i) => (
            <FlowLine
              key={i}
              dashed={skipped(edge)}
              track={bends.at(i)}
              from={height - slots.length + 2 * from + 1}
              to={height - next.slots.length + 2 * to + 1}
            />
          ))
        }
      >
        {slots.map(slotView)}
      </FlowColumn>
    )
  }
  return (
    <FlowFrame
      label={label}
      value={value}
      onValueChange={onValueChange}
      panel={children}
    >
      {columns.map(columnView)}
    </FlowFrame>
  )
}
