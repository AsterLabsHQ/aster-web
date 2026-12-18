import {
  AgentAvatar,
  Avatar,
  GridOptions,
  GridHint,
  GridValue,
  StatusDot,
} from '@aster/ui'
import type { CellContent } from './types'

function label(cell: CellContent, empty: string) {
  switch (cell.kind) {
    case 'options':
      return cell.options.map((o) => o.label).join(' ')
    case 'person':
      return cell.name
    case 'empty':
      return empty
    case 'node':
      return [cell.name, cell.state].join(' ')
    case 'text':
    case 'risk':
    case 'link':
    case 'date':
      return cell.text
  }
}
type Props = { cell: CellContent; width: number; emptyText: string }
export function Content({
  active,
  cell,
  width,
  emptyText,
}: Props & { active: boolean }) {
  return (
    <GridHint
      onOpen={cell.kind === 'link' ? cell.onOpen : undefined}
      active={active}
      label={label(cell, emptyText)}
    >
      <Value cell={cell} width={width} emptyText={emptyText} />
    </GridHint>
  )
}

function Value({ cell, width, emptyText }: Props) {
  switch (cell.kind) {
    case 'text':
    case 'link':
    case 'date':
      return <GridValue tone={cell.kind}>{cell.text}</GridValue>
    case 'risk':
      return <GridValue tone={cell.tone}>{cell.text}</GridValue>
    case 'empty':
      return <GridValue muted>{emptyText}</GridValue>
    case 'person':
      return (
        <>
          {cell.agent === true ? (
            <AgentAvatar name={cell.name} decorative />
          ) : (
            <Avatar memberId={cell.memberId} name={cell.name} decorative />
          )}
          <GridValue>{cell.name}</GridValue>
        </>
      )
    case 'node':
      return (
        <>
          <StatusDot hue={cell.hue} />
          <GridValue>{cell.name}</GridValue>
          <GridValue muted>{cell.state}</GridValue>
        </>
      )
    case 'options':
      return (
        <GridOptions
          options={cell.options}
          width={width}
          overflowText={cell.overflowText}
          overflowLabel={cell.overflowLabel}
        />
      )
  }
}
