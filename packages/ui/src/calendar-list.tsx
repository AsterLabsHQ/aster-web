import type { OptionHue, WorkItemType } from '@aster/tokens'
import { Button as BaseButton } from '@base-ui/react/button'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { useState } from 'react'
import { StatusDot } from './badge'
import { Button } from './controls'
import { PopoverContent } from './popover'
import { TypeIcon } from './type-icon'

// Which day has its list open. All days share one.
export function useCalendarList<Payload>() {
  const [handle] = useState(() => BasePopover.createHandle<Payload>())
  return handle
}

export type CalendarListItem = {
  readonly id: string
  readonly title: string
  readonly type: WorkItemType
  readonly dates: string
  readonly status?:
    { readonly label: string; readonly hue: OptionHue } | undefined
}

// All items of one day. It opens from the number of the day and from its last line.
export function CalendarDayList<Payload>({
  handle,
  title,
  items,
  emptyText,
  add,
  onOpen,
}: {
  handle: ReturnType<typeof BasePopover.createHandle<Payload>>
  title: (payload: Payload) => string
  items: (payload: Payload) => readonly CalendarListItem[]
  emptyText: string
  add?:
    | {
        readonly label: string
        readonly onPress: (payload: Payload, opener: HTMLElement) => void
      }
    | undefined
  onOpen: (id: string) => void
}) {
  function list(payload: Payload) {
    const all = items(payload)
    return (
      <PopoverContent
        size="popover"
        side="bottom"
        align="start"
        titleHidden={false}
        title={title(payload)}
      >
        {all.length === 0 && (
          <p className="text-body text-muted-foreground">{emptyText}</p>
        )}
        {all.map(({ id, title, type, dates, status }) => (
          <BaseButton
            key={id}
            type="button"
            onClick={() => {
              handle.close()
              onOpen(id)
            }}
            className="flex w-full cursor-pointer items-start gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent"
          >
            <TypeIcon type={type} size="sm" />
            <span className="flex min-w-0 grow flex-col">
              <span className="truncate text-body">{title}</span>
              <span className="flex items-center gap-1.5 text-caption text-muted-foreground">
                {dates}
                {status && (
                  <>
                    <StatusDot hue={status.hue} />
                    <span className="min-w-0 truncate">{status.label}</span>
                  </>
                )}
              </span>
            </span>
          </BaseButton>
        ))}
        {add && (
          <div className="mt-2">
            <Button
              variant="ghost"
              size="sm"
              icon="Plus"
              onClick={(event) => {
                add.onPress(payload, event.currentTarget)
                handle.close()
              }}
            >
              {add.label}
            </Button>
          </div>
        )}
      </PopoverContent>
    )
  }
  return (
    <BasePopover.Root handle={handle}>
      {({ payload }) => payload !== undefined && list(payload)}
    </BasePopover.Root>
  )
}
