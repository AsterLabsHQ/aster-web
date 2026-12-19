import {
  AgentAvatar,
  Avatar,
  AvatarGroup,
  GridOptions,
  GridHint,
  GridValue,
  StatusDot,
} from '@aster/ui'
import { createContext, use } from 'react'
import type { CellContent } from './types'

export const Editing = createContext(false)

function label(cell: CellContent, empty: string) {
  switch (cell.kind) {
    case 'options':
      return cell.options.map((o) => o.label).join(' ')
    case 'people':
      return cell.label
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

type Props = {
  cell: CellContent
  width: number
  emptyText: string
  pending?: boolean | undefined
}

export function Content({
  active,
  cell,
  width,
  emptyText,
  pending = false,
  errorText,
  onLinkPress,
}: Props & {
  active: boolean
  errorText?: string | undefined
  onLinkPress: (assistive: boolean) => boolean
}) {
  const suppressLink = cell.kind === 'link' && use(Editing)
  function openLink(assistive: boolean) {
    if (cell.kind !== 'link') return
    if (onLinkPress(assistive)) cell.onOpen()
  }
  return (
    <GridHint
      onOpen={cell.kind === 'link' && !suppressLink ? openLink : undefined}
      active={active}
      label={errorText ?? label(cell, emptyText)}
    >
      <Value
        cell={cell}
        width={width}
        emptyText={emptyText}
        pending={pending}
      />
    </GridHint>
  )
}

function Value({ cell, width, emptyText, pending = false }: Props) {
  switch (cell.kind) {
    case 'text':
    case 'link':
    case 'date':
      return (
        <GridValue tone={cell.kind} muted={pending}>
          {cell.text}
        </GridValue>
      )
    case 'risk':
      return (
        <GridValue tone={cell.tone} muted={pending}>
          {cell.text}
        </GridValue>
      )
    case 'empty':
      return <GridValue muted>{emptyText}</GridValue>
    case 'person':
      return (
        <>
          {cell.agent === true ? (
            <AgentAvatar name={cell.name} decorative />
          ) : (
            <Avatar
              src={cell.src}
              memberId={cell.memberId}
              name={cell.name}
              decorative
            />
          )}
          <GridValue muted={pending}>{cell.name}</GridValue>
        </>
      )
    case 'people':
      return (
        <AvatarGroup
          people={cell.people}
          label={cell.label}
          overflowText={cell.overflowText}
          overflowLabel={cell.overflowLabel}
        />
      )
    case 'node':
      return (
        <>
          <StatusDot hue={cell.hue} />
          <GridValue muted={pending}>{cell.name}</GridValue>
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
