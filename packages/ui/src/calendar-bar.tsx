import type { OptionHue, WorkItemType } from '@aster/tokens'
import { Button as BaseButton } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import { Fragment, useState, type PointerEvent } from 'react'
import { StatusDot } from './badge'
import { CalendarPlace } from './calendar-place'
import {
  calendarColumns,
  type CalendarColumn,
  type CalendarLine,
  type CalendarSpan,
} from './calendar-places'
import { TypeIcon } from './type-icon'

const bar = cva(
  'relative flex h-control-xs w-full min-w-0 items-center gap-1 border px-1 text-left text-caption select-none',
  {
    variants: {
      begins: { true: 'rounded-l-xs', false: 'border-l-0' },
      ends: { true: 'rounded-r-xs', false: 'border-r-0' },
      look: {
        plain:
          'border-border bg-timeline-bar text-foreground hover:bg-accent hover:shadow-raised',
        opened: 'border-primary bg-selected text-selected-foreground',
        pending: 'border-border-subtle bg-sunken text-muted-foreground',
        draft: 'border-primary bg-selected text-foreground shadow-raised',
        old: 'border-dashed border-border-strong bg-transparent text-muted-foreground',
      },
      pointer: {
        press: 'pointer-events-auto cursor-pointer',
        move: 'pointer-events-auto cursor-grab',
        // The days under a bar are the target while something is dragged.
        through: 'pointer-events-none',
      },
    },
  },
)

const gap = cva('pb-0.5', {
  variants: {
    begins: { true: 'pl-1', false: '' },
    ends: { true: 'pr-1', false: '' },
  },
})

export type CalendarBarLook = 'plain' | 'opened' | 'pending' | 'draft' | 'old'
export type CalendarBarPart = 'bar' | 'start' | 'end'

export function CalendarBar({
  column,
  span,
  line,
  begins,
  ends,
  look,
  through,
  movable,
  title,
  name,
  type,
  color,
  onPress,
  onTake,
  onDrag,
}: {
  column: CalendarColumn
  span: CalendarSpan
  line: CalendarLine
  // Whether the first and the last day of the item lie in this week.
  begins: boolean
  ends: boolean
  look: CalendarBarLook
  through: boolean
  movable: boolean
  title: string
  // The title with the dates and what the color stands for.
  name: string
  type: WorkItemType
  color?: OptionHue | undefined
  onPress: () => void
  // The pointer took the bar at the day of this column.
  onTake: (part: CalendarBarPart, column: number) => void
  // It went far enough on the bar to mean a drag. A quick one is over the days at once.
  onDrag: () => void
}) {
  const [press, setPress] = useState<{
    readonly x: number
    readonly y: number
  }>()
  const columns = calendarColumns.slice(column, column + span)
  const last = column + span - 1
  function down(
    { button, pointerType, clientX: x, clientY: y }: PointerEvent<HTMLElement>,
    part: CalendarBarPart,
    at: number,
  ) {
    if (button !== 0 || pointerType === 'touch') return
    setPress({ x, y })
    onTake(part, at)
  }
  function move(event: PointerEvent<HTMLElement>) {
    if (!press) return
    const held = event.buttons !== 0
    const far = Math.hypot(event.clientX - press.x, event.clientY - press.y)
    // Fewer pixels are a trembling hand.
    if (held && far < 4) return
    setPress(undefined)
    if (held) onDrag()
  }
  const grip = movable ? 'move' : 'press'
  const pointer = through ? 'through' : grip
  return (
    <CalendarPlace column={column} span={span} line={line}>
      <div className={gap({ begins, ends })}>
        <BaseButton
          type="button"
          tabIndex={-1}
          data-calendar-bar=""
          aria-current={look === 'opened' || undefined}
          aria-label={name}
          onClick={onPress}
          onPointerMove={move}
          className={bar({
            begins,
            ends,
            look,
            pointer,
          })}
        >
          <TypeIcon type={type} size="sm" />
          <span className="min-w-0 grow truncate">{title}</span>
          {color && <StatusDot hue={color} />}
          {movable && (
            <span
              aria-hidden="true"
              className="absolute inset-0 grid auto-cols-fr grid-flow-col"
            >
              {columns.map((at) => (
                <Fragment key={at}>
                  {' '}
                  <span
                    onPointerDown={(event) => {
                      down(event, 'bar', at)
                    }}
                  />
                </Fragment>
              ))}
            </span>
          )}
          {movable && begins && (
            <span
              aria-hidden="true"
              onPointerDown={(event) => {
                down(event, 'start', column)
              }}
              className="absolute inset-y-0 left-0 w-1.5 cursor-col-resize"
            />
          )}
          {movable && ends && (
            <span
              aria-hidden="true"
              onPointerDown={(event) => {
                down(event, 'end', last)
              }}
              className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize"
            />
          )}
        </BaseButton>
      </div>
    </CalendarPlace>
  )
}
