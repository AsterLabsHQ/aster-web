import type { OptionHue } from '@aster/tokens'
import { AgentAvatar, Avatar } from './avatar'
import { AvatarGroup } from './avatar-group'
import { StatusDot } from './badge'
import { GridValue, GridOptions, type GridMark } from './grid-value'

export type GridPerson = {
  readonly memberId: string
  readonly name: string
  readonly src?: string | undefined
  readonly agent?: boolean | undefined
}

export type CellContent =
  | { kind: 'text'; text: string }
  | {
      kind: 'options'
      options: readonly {
        label: string
        hue: OptionHue
        variant?: 'subtle' | 'solid' | undefined
      }[]
      // What else holds for the value, as small signs that never give way to it.
      marks?: readonly GridMark[] | undefined
      overflowText: (hidden: number) => string
      overflowLabel: (hidden: number) => string
    }
  | {
      kind: 'person'
      name: string
      memberId: string
      src?: string | undefined
      agent?: boolean | undefined
    }
  | {
      kind: 'people'
      people: readonly GridPerson[]
      label: string
      overflowText: (hidden: number) => string
      overflowLabel: (hidden: number) => string
    }
  | { kind: 'date'; text: string }
  | { kind: 'node'; name: string; state: string; hue: OptionHue }
  | { kind: 'risk'; text: string; tone: 'destructive' | 'warning' }
  | { kind: 'link'; text: string; onOpen: () => void }
  | { kind: 'empty' }

export function cellLabel(cell: CellContent, empty: string) {
  switch (cell.kind) {
    case 'options':
      return [...cell.options, ...(cell.marks ?? [])]
        .map((o) => o.label)
        .join(' ')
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
  width?: number | undefined
  emptyText?: string | undefined
  pending?: boolean | undefined
}

export function CellAvatar({ person }: { person: GridPerson }) {
  return person.agent === true ? (
    <AgentAvatar name={person.name} decorative />
  ) : (
    <Avatar
      src={person.src}
      memberId={person.memberId}
      name={person.name}
      decorative
    />
  )
}

export function CellValue({ cell, width, emptyText, pending = false }: Props) {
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
          <CellAvatar person={cell} />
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
          marks={cell.marks}
          width={width}
          overflowText={cell.overflowText}
          overflowLabel={cell.overflowLabel}
        />
      )
  }
}
