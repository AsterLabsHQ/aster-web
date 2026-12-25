import { ChevronRight } from '@aster/ui/icons'
import { Fieldset } from '@base-ui/react/fieldset'
import { Button } from '@base-ui/react/button'
import { Tooltip } from '@base-ui/react/tooltip'
import { useContext, type FocusEvent, type ReactNode, type Ref } from 'react'
import { IconButtonControl } from './icon-button'
import type { Part, BoardColumnData, BoardLabels } from './board-data'
import {
  type BoardFocus,
  laneFocus,
  useFocusPart,
  buttonKey,
} from './board-focus'
import { useHints } from './board-hints'
import { ColumnMark } from './board-mark'
import { WindowPart, roles } from './board-window'

export function BoardLaneFrame({
  ref,
  index,
  lane,
  current,
  labels,
  active,
  forbidden,
  focusRef,
  returnRef,
  opened,
  onFocus,
  onBlur,
  onToggle,
  onAdd,
  children,
}: Part &
  BoardFocus & {
    index: number
    lane: BoardColumnData
    opened: boolean
    current: boolean
    labels: BoardLabels
    forbidden: boolean
    onToggle: () => void
    onAdd: (() => void) | undefined
  }) {
  const within = useContext(laneFocus)
  const bindElement = useFocusPart(focusRef, active ? returnRef : undefined)
  const { title, mark, collapsed, addable } = lane
  const count = labels.count(lane.count)
  const name = [title, count].join(' ')
  const { values } = useHints()
  return (
    <div ref={ref} data-index={index} className="isolate pb-4">
      <Fieldset.Root data-board-lane="" aria-label={name} className="min-w-0">
        <div
          data-board-lane-header=""
          className="sticky top-11 z-sticky h-control-lg border-t border-border bg-background"
        >
          <div
            data-board-lane-actions=""
            data-forbidden={forbidden ? '' : undefined}
            className="sticky left-4 flex h-full w-max max-w-72 items-center gap-1 data-forbidden:opacity-60 motion-safe:transition-opacity motion-safe:duration-fast"
          >
            <Button
              ref={bindElement}
              aria-current={opened || undefined}
              tabIndex={active ? 0 : -1}
              onFocus={onFocus}
              onBlur={onBlur}
              onClick={onToggle}
              onKeyDown={buttonKey}
              aria-expanded={!collapsed}
              className="flex h-control-sm min-w-0 cursor-pointer items-center gap-2 rounded-sm px-1 font-medium hover:bg-accent"
            >
              <span
                aria-hidden="true"
                className={
                  collapsed
                    ? 'inline-flex shrink-0 text-muted-foreground'
                    : 'inline-flex shrink-0 rotate-90 text-muted-foreground'
                }
              >
                <ChevronRight size="sm" />
              </span>
              <ColumnMark mark={mark} />
              <Tooltip.Trigger
                render={<span />}
                handle={values}
                payload={title}
                tabIndex={-1}
                className="truncate"
              >
                {title}
              </Tooltip.Trigger>
              <span className="shrink-0 text-caption font-normal text-muted-foreground tabular-nums">
                {count}
              </span>
            </Button>
            {addable && onAdd && (
              <IconButtonControl
                muted
                tabIndex={current && within ? 0 : -1}
                onKeyDown={buttonKey}
                action={{
                  icon: 'Plus',
                  label: labels.add(title),
                  onClick: onAdd,
                }}
              />
            )}
          </div>
        </div>
        {!collapsed && <div className="flex gap-3">{children}</div>}
      </Fieldset.Root>
    </div>
  )
}

export function BoardCell({
  ref,
  column,
  label,
  labels,
  active,
  activeDescendant,
  focusRef,
  returnRef,
  onFocus,
  onBlur,
  forbidden,
  children,
  more,
}: Part &
  BoardFocus & {
    column: BoardColumnData
    label: string
    labels: BoardLabels
    activeDescendant: string | undefined
    forbidden: boolean
    more?: ReactNode
  }) {
  // Focus events from the portalled move menu also reach the list.
  function focus(event: FocusEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) onFocus()
  }
  function blur(event: FocusEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget) onBlur()
  }
  const bindElement = useFocusPart(focusRef, active ? returnRef : undefined)
  return (
    <div
      ref={ref}
      data-board-cell=""
      data-forbidden={forbidden ? '' : undefined}
      className={
        column.collapsed
          ? 'w-11 shrink-0 rounded-sm bg-muted py-2 text-center text-caption text-muted-foreground tabular-nums data-forbidden:opacity-60 motion-safe:transition-opacity motion-safe:duration-fast'
          : 'w-72 shrink-0 data-forbidden:opacity-60 motion-safe:transition-opacity motion-safe:duration-fast'
      }
    >
      {column.collapsed
        ? labels.count(column.count)
        : column.count > 0 && (
            <>
              <WindowPart
                ref={bindElement}
                role={roles.column}
                flow
                label={label}
                activeDescendant={activeDescendant}
                active={active}
                onFocus={focus}
                onBlur={blur}
              >
                {children}
              </WindowPart>
              {more}
            </>
          )}
    </div>
  )
}

export function BoardMore({
  ref,
  label,
  active,
  focusRef,
  returnRef,
  onFocus,
  onBlur,
  onClick,
}: BoardFocus & {
  ref: Ref<HTMLDivElement>
  label: string
  onClick: () => void
}) {
  const bindElement = useFocusPart(focusRef, active ? returnRef : undefined)
  return (
    <div ref={ref} data-board-more="">
      <Button
        ref={bindElement}
        tabIndex={active ? 0 : -1}
        onFocus={onFocus}
        onBlur={onBlur}
        onClick={onClick}
        onKeyDown={buttonKey}
        className="flex h-control-lg w-full cursor-pointer items-center justify-center rounded-sm font-medium hover:bg-accent"
      >
        {label}
      </Button>
    </div>
  )
}
