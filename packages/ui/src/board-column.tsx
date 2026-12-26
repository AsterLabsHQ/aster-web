import { ChevronRight, Plus } from '@aster/ui/icons'
import { Button } from '@base-ui/react/button'
import { Tooltip } from '@base-ui/react/tooltip'
import { useContext, useState, type MouseEvent, type Ref } from 'react'
import { cardColumn } from './board-actions'
import { IconButtonControl } from './icon-button'
import type { Part, BoardColumnData, BoardLabels } from './board-data'
import {
  type FocusRef,
  laneFocus,
  useFocusPart,
  buttonKey,
} from './board-focus'
import { useHints } from './board-hints'
import { ColumnMark } from './board-mark'
import { WindowPart, roles } from './board-window'

export function BoardColumnFrame({
  ref,
  headingOnly = false,
  current = false,
  targetRef,
  forbidden,
  scrollRef,
  focusRef,
  returnRef,
  opened,
  column,
  active,
  activeDescendant,
  labels,
  onFocus,
  onBlur,
  onToggle,
  onAdd,
  children,
}: Part & {
  targetRef: (node: HTMLElement | null) => void
  forbidden: boolean
  headingOnly?: boolean
  current?: boolean
  scrollRef?: (element: HTMLDivElement | null) => void
  focusRef: FocusRef
  returnRef?: Ref<HTMLElement> | undefined
  opened: boolean
  column: BoardColumnData
  active: boolean
  activeDescendant: string | undefined
  labels: BoardLabels
  onFocus: (header: boolean) => void
  onBlur: () => void
  onToggle: () => void
  onAdd?: ((event: MouseEvent<HTMLButtonElement>) => void) | undefined
}) {
  const { title, count, limit, collapsed, mark, addable } = column
  const empty = count === 0
  const footer = !headingOnly && labels.addItem !== undefined
  const { values } = useHints()
  const over =
    limit !== undefined && count > limit
      ? labels.overLimit(count, limit)
      : undefined
  const number = labels.count(count, limit)
  const name = [title, over ?? number].join(' ')
  const badge =
    over !== undefined ? (
      <Tooltip.Trigger
        render={<span />}
        handle={values}
        payload={over}
        className="shrink-0 text-caption whitespace-nowrap text-warning-text tabular-nums"
      >
        <span aria-hidden="true">{number}</span>
        <span className="sr-only">{over}</span>
      </Tooltip.Trigger>
    ) : (
      <span className="shrink-0 text-caption whitespace-nowrap text-muted-foreground tabular-nums">
        {number}
      </span>
    )
  const tabIndex = active ? 0 : -1
  const [inside, setInside] = useState(false)
  const within = useContext(laneFocus)
  const headerTabIndex = (active && inside) || (current && within) ? 0 : -1
  const bindElement = useFocusPart(focusRef, active ? returnRef : undefined)

  function attachList(element: HTMLDivElement | null) {
    scrollRef?.(element)
    if (!empty) bindElement(element)
  }

  function attachStrip(element: HTMLElement | null) {
    targetRef(element)
    bindElement(element)
  }

  function headerFocus() {
    setInside(true)
    onFocus(true)
  }
  function listFocus() {
    setInside(true)
    onFocus(false)
  }
  function blur() {
    setInside(false)
    onBlur()
  }
  return (
    <div
      ref={ref}
      className="pointer-events-none absolute top-0 left-0 h-full w-(--spacer-width)"
    >
      {collapsed ? (
        <Button
          ref={attachStrip}
          data-board-strip=""
          aria-current={opened || undefined}
          data-forbidden={forbidden ? '' : undefined}
          onFocus={listFocus}
          onBlur={blur}
          tabIndex={tabIndex}
          onClick={onToggle}
          onKeyDown={buttonKey}
          className={
            headingOnly
              ? 'pointer-events-auto absolute top-0 left-full h-full w-11 cursor-pointer rounded-sm bg-muted hover:bg-muted-hover focus-visible:-outline-offset-2 data-forbidden:opacity-60 motion-safe:transition-opacity motion-safe:duration-fast'
              : 'pointer-events-auto absolute top-0 left-full flex h-full w-11 cursor-pointer flex-col items-center gap-2 rounded-md bg-muted py-3 font-medium hover:bg-muted-hover focus-visible:-outline-offset-2 data-forbidden:opacity-60 motion-safe:transition-opacity motion-safe:duration-fast'
          }
        >
          <span className="sr-only">{labels.expand(name)}</span>
          {headingOnly ? (
            <Tooltip.Trigger
              render={<span />}
              handle={values}
              payload={title}
              tabIndex={-1}
              className="flex h-full items-center justify-center gap-1"
            >
              <ColumnMark mark={mark} />
              <ChevronRight size="sm" />
            </Tooltip.Trigger>
          ) : (
            <>
              <ColumnMark mark={mark} />
              <span
                aria-hidden="true"
                className="flex min-h-0 flex-col items-center gap-2"
              >
                {badge}
                <span data-board-vertical="" className="min-h-0 truncate">
                  {title}
                </span>
              </span>
            </>
          )}
        </Button>
      ) : (
        <div
          ref={targetRef}
          data-board-column=""
          data-forbidden={forbidden ? '' : undefined}
          className="pointer-events-auto absolute top-0 left-full flex h-full w-72 flex-col data-forbidden:opacity-60 motion-safe:transition-opacity motion-safe:duration-fast"
        >
          <div className="flex h-control-xl shrink-0 items-center gap-2 pl-1">
            <ColumnMark mark={mark} />
            <span className="truncate font-medium">{title}</span>
            {badge}
            <div className="ml-auto flex shrink-0 items-center">
              <span data-board-collapse="" className="inline-flex">
                <IconButtonControl
                  muted
                  tabIndex={empty ? tabIndex : headerTabIndex}
                  onFocus={headerFocus}
                  onBlur={blur}
                  onKeyDown={buttonKey}
                  attach={empty || headingOnly ? bindElement : null}
                  action={{
                    icon: 'FoldHorizontal',
                    label: labels.collapse(empty ? name : title),
                    onClick: onToggle,
                  }}
                />
              </span>
              {addable && onAdd && !footer && (
                <IconButtonControl
                  muted
                  tabIndex={headerTabIndex}
                  onFocus={headerFocus}
                  onBlur={blur}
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
          {headingOnly ? null : empty ? (
            <div className="py-3 text-center text-muted-foreground">
              {labels.empty}
            </div>
          ) : (
            <WindowPart
              ref={attachList}
              flow={false}
              role={roles.column}
              label={name}
              activeDescendant={activeDescendant}
              active={active && !empty}
              onFocus={listFocus}
              onBlur={blur}
            >
              <cardColumn.Provider value={column.id}>
                {children}
              </cardColumn.Provider>
            </WindowPart>
          )}
          {addable && onAdd && footer && (
            <Button
              tabIndex={headerTabIndex}
              aria-label={labels.add(title)}
              onFocus={headerFocus}
              onBlur={blur}
              onKeyDown={buttonKey}
              onClick={onAdd}
              className="flex h-control-lg w-full shrink-0 cursor-pointer items-center justify-center gap-1 rounded-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Plus size="sm" />
              {labels.addItem}
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
