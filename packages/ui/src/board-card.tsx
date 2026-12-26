import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import { useContext, useState, type MouseEvent, type PointerEvent } from 'react'
import {
  CellAvatar,
  CellValue,
  cellLabel,
  type CellContent,
} from './cell-value'
import { position } from './edge-scroll'
import { Glyph } from './glyph'
import { GridCheckbox } from './grid-controls'
import { GridValue } from './grid-value'
import { useDensity, useScope } from './scope'
import { Spinner } from './spinner'
import { Tag } from './tag'
import { TypeIcon } from './type-icon'
import type { BoardFact, BoardCardData } from './board-data'
import { useHints } from './board-hints'
import { actions, cardColumn } from './board-actions'
import { NobodyAvatar } from './board-mark'

export type Press = (mode: 'open' | 'toggle' | 'extend') => void

const surface = cva(
  'group flex cursor-pointer flex-col rounded-md border text-body text-card-foreground select-none hover:shadow-raised',
  {
    variants: {
      density: { comfortable: 'gap-2 p-3', compact: 'gap-1.5 p-2' },
      selected: {
        true: 'bg-selected hover:bg-selected-hover',
        false: 'border-border bg-card',
      },
      theme: { light: '', dark: '' },
      dragging: { true: 'opacity-40' },
    },
    compoundVariants: [
      { selected: true, theme: 'light', class: 'border-primary' },
      { selected: true, theme: 'dark', class: 'border-selected-foreground' },
    ],
  },
)

function factCell(content: BoardFact['content']): CellContent {
  return content.kind === 'number'
    ? { kind: 'text', text: content.text }
    : content
}

function Fact({ fact }: { fact: BoardFact }) {
  const { values } = useHints()
  const cell = factCell(fact.content)
  const value = cellLabel(cell, '')
  // A yes shows as the name of its field.
  const label = value === fact.field ? value : [fact.field, value].join(' ')
  return (
    <Tooltip.Trigger
      render={<span />}
      handle={values}
      payload={label}
      className="flex max-w-full min-w-0 items-center"
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className="flex min-w-0 items-center gap-1">
        {(cell.kind === 'text' || cell.kind === 'date') && (
          <span className="inline-flex shrink-0">
            <Glyph name={fact.icon} size="sm" />
          </span>
        )}
        <CellValue cell={cell} />
      </span>
    </Tooltip.Trigger>
  )
}

export function Card({
  card,
  dragging,
  moving,
  selected,
  showCheckbox,
  pending,
  unassignedLabel,
  onPress,
}: {
  card: BoardCardData
  dragging?: boolean
  moving?: string | undefined
  selected: boolean
  showCheckbox: boolean
  pending: boolean
  unassignedLabel: string
  onPress?: Press
}) {
  const commands = useContext(actions)
  const columnId = useContext(cardColumn)
  const { titles } = useHints()
  const density = useDensity()
  const { theme } = useScope()
  const [pointer, setPointer] = useState<number>()
  const checkbox = showCheckbox || pending
  const { priority, facts, agentText, person, note } = card
  function press(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    if (event.pointerType !== 'touch') event.preventDefault()
    const gesture = commands?.get()
    if (
      gesture &&
      moving === undefined &&
      !event.shiftKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      gesture.down(
        event,
        card,
        position(event.currentTarget, event.clientX, event.clientY),
        columnId,
      )
      return
    }
    setPointer(event.pointerId)
  }
  function context(event: MouseEvent) {
    const gesture = commands?.get()
    if (!gesture) return
    event.preventDefault()
    if (moving === undefined) gesture.context(card, columnId)
  }
  function cancel() {
    setPointer(undefined)
  }
  function release(event: PointerEvent) {
    if (event.button !== 0 || pointer !== event.pointerId) return
    cancel()
    onPress?.(
      event.shiftKey
        ? 'extend'
        : event.ctrlKey || event.metaKey
          ? 'toggle'
          : 'open',
    )
  }
  function toggle(shift: boolean) {
    onPress?.(shift ? 'extend' : 'toggle')
  }
  function keepFocus(event: PointerEvent) {
    event.stopPropagation()
    event.preventDefault()
  }
  return (
    <div
      data-board-card=""
      data-dragging={dragging === true ? '' : undefined}
      data-moving={moving === undefined ? undefined : ''}
      className={surface({
        selected,
        density,
        theme,
        dragging,
      })}
      onContextMenu={context}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={cancel}
    >
      <div className="flex h-6 items-center gap-0.5 text-caption text-muted-foreground tabular-nums">
        <span
          aria-hidden="true"
          className="inline-flex size-6 shrink-0 items-center"
        >
          {!checkbox && (
            <span className="inline-flex group-hover:hidden">
              <TypeIcon type={card.type} size="sm" />
            </span>
          )}
          <span
            onPointerDown={keepFocus}
            onPointerUp={keepFocus}
            className={
              checkbox ? 'inline-flex' : 'hidden group-hover:inline-flex'
            }
          >
            <GridCheckbox
              leading
              label={card.key}
              checked={selected}
              busy={pending}
              onToggle={toggle}
            />
          </span>
        </span>
        <span className="min-w-0 flex-1 truncate">{card.key}</span>
        {moving !== undefined && <Spinner size="sm" label={moving} />}
        {priority && (
          <span aria-hidden="true" className="ml-1 inline-flex min-w-0">
            <Tag hue={priority.hue}>{priority.label}</Tag>
          </span>
        )}
      </div>
      <Tooltip.Trigger
        render={<span />}
        tabIndex={-1}
        handle={titles}
        payload={card.title}
        className="line-clamp-2 text-body font-medium wrap-anywhere"
      >
        {card.title}
      </Tooltip.Trigger>
      {priority && <span className="sr-only">{priority.label}</span>}
      {(facts.length > 0 || agentText !== undefined) && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-muted-foreground">
          {facts.map((fact, index) => (
            <Fact key={index} fact={fact} />
          ))}
          {agentText !== undefined && (
            <Tag hue="blue" agent>
              {agentText}
            </Tag>
          )}
        </div>
      )}
      {(person !== undefined || note !== undefined) && (
        <div className="flex items-center gap-2 text-caption text-muted-foreground">
          {person !== undefined && (
            <div className="flex min-w-0 items-center gap-1.5">
              {person === null ? (
                <NobodyAvatar />
              ) : (
                <CellAvatar person={person} />
              )}
              <span className="truncate">
                {person === null ? unassignedLabel : person.name}
              </span>
            </div>
          )}
          {note && (
            <span className="ml-auto flex max-w-full shrink-0">
              {note.tone !== undefined ? (
                <GridValue tone={note.tone}>{note.text}</GridValue>
              ) : (
                <GridValue muted>{note.text}</GridValue>
              )}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
