import { Popover } from '@base-ui/react/popover'
import { Button as BaseButton } from '@base-ui/react/button'
import { cva } from 'class-variance-authority'
import {
  useImperativeHandle,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { CalendarColumnPlace, CalendarPlace } from './calendar-place'
import type { CalendarColumn, CalendarLine } from './calendar-places'
import { useRequestedFocus } from './form-control'
import { IconFace } from './icon-button'

const ground = cva(
  'group pointer-events-auto relative h-full border-border-subtle',
  {
    variants: {
      begins: { true: '', false: 'border-l' },
      back: {
        plain: '',
        off: 'bg-timeline-nonworking',
        target: 'bg-accent',
      },
    },
  },
)

const number = cva(
  'pointer-events-auto inline-flex h-6 min-w-6 cursor-pointer items-center justify-center rounded-sm px-1 text-caption tabular-nums',
  {
    variants: {
      look: {
        plain: 'text-foreground hover:bg-accent',
        muted: 'text-muted-foreground hover:bg-accent',
        today: 'bg-primary font-medium text-primary-foreground',
      },
    },
  },
)

type DayHandle<Payload> = ReturnType<typeof Popover.createHandle<Payload>>

function currentDate(today: boolean) {
  return today ? 'date' : undefined
}

export function CalendarDay<Payload>({
  column,
  number: text,
  name,
  look,
  ground: back,
  handle,
  payload,
  focusRequest,
  focusRef,
  tabbable,
  more,
  onOver,
  onDrop,
  add,
  children,
}: {
  column: CalendarColumn
  number: number
  // The whole date, and how many items the day has.
  name: string
  look: 'plain' | 'muted' | 'today'
  ground: 'plain' | 'off' | 'target'
  // Opens the list of the day.
  handle: DayHandle<Payload>
  payload: Payload
  focusRequest?: object | undefined
  // The focus comes back here from the details of an item.
  focusRef?: Ref<HTMLElement> | undefined
  tabbable: boolean
  // What the last line says when the day has more bars than lines.
  more?: { readonly line: CalendarLine; readonly text: string } | undefined
  onOver: (event: PointerEvent<HTMLElement>) => void
  onDrop: () => void
  add?:
    | {
        readonly label: string
        readonly onPress: (opener: HTMLElement) => void
      }
    | undefined
  children?: ReactNode
}) {
  const target = useRequestedFocus<HTMLButtonElement>(focusRequest)
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(
    focusRef,
    () => target.current,
    [target],
  )
  const begins = column === 0
  function press(event: MouseEvent<HTMLElement>) {
    add?.onPress(event.currentTarget)
  }
  return (
    <td className="contents">
      <CalendarColumnPlace column={column}>
        <div
          data-calendar-day=""
          onPointerMove={onOver}
          onPointerUp={onDrop}
          className={ground({ begins, back })}
        >
          {add && (
            <BaseButton
              type="button"
              tabIndex={-1}
              aria-label={add.label}
              onClick={press}
              className="absolute top-1 right-1 cursor-pointer rounded-sm opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
            >
              <IconFace icon="Plus" size="xs" />
            </BaseButton>
          )}
        </div>
      </CalendarColumnPlace>
      <CalendarPlace column={column}>
        <div className="flex h-8 items-center px-1">
          <Popover.Trigger
            handle={handle}
            payload={payload}
            ref={target}
            tabIndex={tabbable ? 0 : -1}
            aria-label={name}
            aria-current={currentDate(look === 'today')}
            className={number({ look })}
          >
            {text}
          </Popover.Trigger>
        </div>
      </CalendarPlace>
      {children}
      {more && (
        <CalendarPlace column={column} line={more.line}>
          <Popover.Trigger
            handle={handle}
            payload={payload}
            tabIndex={-1}
            className="pointer-events-auto mx-1 block h-control-xs max-w-full cursor-pointer truncate rounded-sm px-1 text-left text-caption text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            {more.text}
          </Popover.Trigger>
        </CalendarPlace>
      )}
    </td>
  )
}
