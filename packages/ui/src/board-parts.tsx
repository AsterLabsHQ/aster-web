import type { OptionHue, WorkItemType } from '@aster/tokens'
import { ChevronRight, User, type IconName } from '@aster/ui/icons'
import { Fieldset } from '@base-ui/react/fieldset'
import { Button } from '@base-ui/react/button'
import { Menu } from '@base-ui/react/menu'
import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import {
  createContext,
  useContext,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { StatusDot } from './badge'
import {
  CellAvatar,
  CellValue,
  cellLabel,
  type CellContent,
  type GridPerson,
} from './cell-value'
import { position } from './edge-scroll'
import { Glyph } from './glyph'
import { useListFocus } from './grid-focus'
import { BulkSpace, GridCheckbox } from './grid-parts'
import { GridValue } from './grid-value'
import { useHoverGuard } from './hover-guard'
import { IconButtonControl } from './icon-button'
import { MenuAction, MenuGroup, MenuSeparator } from './menu'
import { popupSurface } from './popup-surface'
import { useDensity, useScope } from './scope'
import { Skeleton } from './skeleton'
import { Spinner } from './spinner'
import { Tag } from './tag'
import { TooltipPortal } from './tooltip'
import { TypeIcon } from './type-icon'

export type BoardColumnData = {
  readonly id: string
  readonly title: string
  readonly mark?:
    | { readonly kind: 'option'; readonly hue: OptionHue }
    | { readonly kind: 'icon'; readonly icon: IconName }
    | ({ readonly kind: 'person' } & GridPerson)
    | { readonly kind: 'unassigned' }
    | undefined
  readonly count: number
  readonly limit?: number | undefined
  readonly collapsed: boolean
  readonly addable: boolean
}

export type BoardFact = {
  readonly field: string
  readonly icon: IconName
  readonly content:
    | Exclude<CellContent, { kind: 'link' } | { kind: 'empty' }>
    | { kind: 'number'; text: string }
}

export type BoardCardData = {
  readonly id: string
  readonly key: string
  readonly title: string
  readonly type: WorkItemType
  readonly priority?:
    { readonly label: string; readonly hue: OptionHue } | undefined
  readonly facts: readonly BoardFact[]
  readonly person?: GridPerson | null | undefined
  readonly note?:
    | { readonly text: string; readonly tone?: 'destructive' | 'warning' }
    | undefined
  readonly agentText?: string | undefined
}

export type BoardLabels = {
  readonly showMore: (count: number) => string
  readonly loading: string
  readonly empty: string
  readonly count: (count: number, limit?: number) => string
  readonly overLimit: (count: number, limit: number) => string
  readonly unassigned: string
  readonly add: (title: string) => string
  readonly collapse: (title: string) => string
  readonly expand: (title: string) => string
}

type Part = { ref: Ref<HTMLDivElement>; children: ReactNode }

export type BoardGesture = {
  down: (
    event: PointerEvent<HTMLElement>,
    card: BoardCardData,
    offset: { x: number; y: number },
  ) => void
  move: (event: PointerEvent<HTMLElement>) => void
  end: (event: PointerEvent<HTMLElement>) => void
  touching: () => boolean
  context: (card: BoardCardData) => void
  refresh: () => void
  cancel: () => void
}

export function captureBoard(viewport: HTMLElement, pointer: number) {
  viewport.setPointerCapture(pointer)
  return () => {
    if (viewport.hasPointerCapture(pointer))
      viewport.releasePointerCapture(pointer)
  }
}

// Keep a fresh handler without subscribing each card to the whole board.
function createActions() {
  let gesture: BoardGesture | undefined
  return {
    bind(next: BoardGesture | undefined) {
      gesture = next
    },
    get: () => gesture,
  }
}

const actions = createContext<ReturnType<typeof createActions> | null>(null)

function createHints() {
  return {
    titles: Tooltip.createHandle<string>(),
    values: Tooltip.createHandle<string>(),
  }
}

const hints = createContext<ReturnType<typeof createHints> | null>(null)

function useHints() {
  const handles = useContext(hints)
  if (!handles) throw Error('BOARD_FRAME_REQUIRED')
  return handles
}

function titleClipped(element: Element) {
  return element.scrollHeight > element.clientHeight
}

function renderHint({ payload }: { payload: string | undefined }) {
  return payload === undefined ? null : <TooltipPortal content={payload} />
}

const cardSpace = cva('w-full', {
  variants: {
    density: { compact: 'pb-1.5', comfortable: 'pb-2' },
    loading: { true: 'h-(--grid-height) overflow-hidden' },
    position: {
      true: 'absolute top-0 translate-y-(--row-y)',
      false: 'relative',
    },
  },
})

function Placeholder() {
  return (
    <div
      className={
        useDensity() === 'compact'
          ? 'flex flex-col gap-1.5 rounded-md border border-border bg-card p-2'
          : 'flex flex-col gap-2 rounded-md border border-border bg-card p-3'
      }
    >
      <div className="w-20">
        <Skeleton shape="text" size="md" />
      </div>
      <div className="flex flex-col gap-1">
        <Skeleton shape="text" size="sm" />
        <Skeleton shape="text" size="sm" />
      </div>
      <div className="w-2/3">
        <Skeleton shape="text" size="md" />
      </div>
      <Skeleton shape="circle" size="md" />
    </div>
  )
}

const laneFocus = createContext(false)

export function BoardFrame({
  label,
  ref,
  onKeyDown,
  trackRef,
  expandedRef,
  collapsedRef,
  insetRef,
  gapRef,
  headerRef,
  laneRef,
  estimateRef,
  bulkProbe,
  children,
  bulk,
  gesture,
  announcement,
  overlay,
}: Part & {
  label: string
  onKeyDown: (event: KeyboardEvent) => void
  trackRef: Ref<HTMLDivElement>
  expandedRef: Ref<HTMLDivElement>
  collapsedRef: Ref<HTMLDivElement>
  insetRef: Ref<HTMLDivElement>
  gapRef: Ref<HTMLDivElement>
  headerRef: Ref<HTMLDivElement>
  laneRef?: Ref<HTMLDivElement> | undefined
  estimateRef: Ref<HTMLDivElement>
  bulkProbe?: Ref<HTMLDivElement> | undefined
  bulk?: ReactNode
  announcement: string
  gesture?: BoardGesture | undefined
  overlay?: ReactNode
}) {
  const density = useDensity()
  const [handles] = useState(createHints)
  const [within, setWithin] = useState(false)
  function enter() {
    setWithin(true)
  }
  function leave() {
    setWithin(false)
  }
  const [commands] = useState(createActions)
  useLayoutEffect(() => {
    commands.bind(gesture)
  }, [commands, gesture])
  const { scrolled, dismissHover, onPointerMove, cancelStaleHover } =
    useHoverGuard()
  function context(event: MouseEvent) {
    if (gesture?.touching() === true) event.preventDefault()
  }
  function track(event: PointerEvent<HTMLDivElement>) {
    onPointerMove(event)
    gesture?.move(event)
  }
  function scroll() {
    dismissHover()
    gesture?.refresh()
  }
  function show(open: boolean, details: Tooltip.Root.ChangeEventDetails) {
    if (cancelStaleHover(open, details)) return
    if (open && (!details.trigger || !titleClipped(details.trigger)))
      details.cancel()
  }
  useLayoutEffect(() => {
    if (!scrolled) return
    if (handles.titles.isOpen) handles.titles.close()
    if (handles.values.isOpen) handles.values.close()
  }, [scrolled, handles])
  return (
    <div className="relative h-full min-w-0">
      <Fieldset.Root
        onKeyDown={onKeyDown}
        onFocus={laneRef ? enter : undefined}
        onBlur={laneRef ? leave : undefined}
        aria-label={label}
        className="relative h-full min-w-0 bg-background"
      >
        <div aria-hidden="true" className="sr-only">
          <div ref={expandedRef} className="flex h-3 w-max pr-3">
            <div className="w-72" />
          </div>
          <div ref={collapsedRef} className="flex h-3 w-max pr-3">
            <div className="w-11" />
          </div>
          <div ref={insetRef} className="size-4" />
          <div ref={gapRef} className={cardSpace({ density })} />
          <div ref={headerRef} className="h-control-xl" />
          {laneRef && <div ref={laneRef} className="h-control-lg" />}
          <div className="w-72">
            <div ref={estimateRef} className={cardSpace({ density })}>
              <Placeholder />
            </div>
          </div>
          {bulkProbe && <BulkSpace ref={bulkProbe} />}
        </div>
        <div
          ref={ref}
          data-aster-scroll=""
          tabIndex={-1}
          onPointerMove={track}
          onPointerLeave={track}
          onContextMenu={context}
          onPointerUp={gesture?.end}
          onPointerCancel={gesture?.end}
          onLostPointerCapture={gesture?.end}
          onScrollCapture={scroll}
          data-board-swimlanes={laneRef ? '' : undefined}
          className={
            laneRef
              ? 'absolute inset-0 overflow-auto'
              : 'absolute inset-0 overflow-x-auto overflow-y-hidden'
          }
        >
          <hints.Provider value={handles}>
            <div
              ref={trackRef}
              data-board-lanes={laneRef ? '' : undefined}
              className={
                laneRef
                  ? 'relative w-(--spacer-width)'
                  : 'relative h-full w-(--spacer-width)'
              }
            >
              <actions.Provider value={gesture ? commands : null}>
                <laneFocus.Provider value={within}>
                  {children}
                </laneFocus.Provider>
              </actions.Provider>
            </div>
            {overlay}
          </hints.Provider>
        </div>

        <Tooltip.Root handle={handles.titles} onOpenChange={show}>
          {renderHint}
        </Tooltip.Root>
        <Tooltip.Root handle={handles.values} onOpenChange={cancelStaleHover}>
          {renderHint}
        </Tooltip.Root>
      </Fieldset.Root>
      <output className="sr-only">{announcement}</output>
      {bulk}
    </div>
  )
}

function NobodyAvatar() {
  return (
    <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-dashed text-muted-foreground">
      <User size="xs" />
    </span>
  )
}

function ColumnMark({ mark }: { mark: BoardColumnData['mark'] }) {
  if (!mark) return null
  switch (mark.kind) {
    case 'option':
      return <StatusDot hue={mark.hue} />
    case 'icon':
      return <Glyph name={mark.icon} />
    case 'person':
      return <CellAvatar person={mark} />
    case 'unassigned':
      return <NobodyAvatar />
  }
}

const roles = { column: 'listbox', card: 'option' } as const
type WindowPartProps = Part & { flow: boolean } & (
    | {
        role: 'listbox'
        label: string
        active: boolean
        activeDescendant: string | undefined
        onFocus: (event: FocusEvent<HTMLDivElement>) => void
        onBlur: (event: FocusEvent<HTMLDivElement>) => void
      }
    | {
        role: 'option'
        label: string | undefined
        loading: boolean
        opened: boolean
        active: boolean
        selected: boolean
        count: number
        index: number
        id: string
      }
  )

function WindowPart(part: WindowPartProps) {
  const { ref } = part
  const density = useDensity()
  const position = !part.flow
  const loading = part.role === roles.card && part.loading
  if (part.role === 'listbox')
    return (
      <div
        role={part.role}
        ref={ref}
        data-aster-scroll={part.flow ? undefined : ''}
        data-board-list=""
        className={
          part.flow
            ? 'w-full'
            : 'min-h-0 flex-1 overflow-x-hidden overflow-y-auto'
        }
        aria-label={part.label}
        aria-multiselectable
        aria-activedescendant={part.activeDescendant}
        tabIndex={part.active ? 0 : -1}
        onFocus={part.onFocus}
        onBlur={part.onBlur}
      >
        {part.children}
      </div>
    )
  return (
    <div
      role={part.role}
      ref={ref}
      id={part.id}
      data-index={part.index}
      data-active={part.active ? '' : undefined}
      aria-label={part.label}
      aria-posinset={part.index + 1}
      aria-setsize={part.count}
      aria-selected={part.selected}
      aria-current={part.opened || undefined}
      className={cardSpace({ density, position, loading })}
    >
      {part.children}
    </div>
  )
}

type FocusRef = (focus: (() => void) | null) => void

function useFocusPart(
  focusRef: FocusRef,
  returnRef: Ref<HTMLElement> | undefined,
) {
  const { node, attach } = useListFocus()
  useImperativeHandle<HTMLElement | null, HTMLElement | null>(
    returnRef,
    () => node,
    [node],
  )
  return (element: HTMLElement | null) => {
    if (returnRef) attach(element)
    focusRef(
      element
        ? () => {
            element.focus({ preventScroll: true })
          }
        : null,
    )
  }
}

function buttonKey(event: KeyboardEvent) {
  if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
}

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
  onAdd?: (() => void) | undefined
}) {
  const { title, count, limit, collapsed, mark, addable } = column
  const empty = count === 0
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
              {addable && onAdd && (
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
              {children}
            </WindowPart>
          )}
        </div>
      )}
    </div>
  )
}

export function BoardHeadings({ children }: { children: ReactNode }) {
  return (
    <div
      data-board-headings=""
      className="sticky top-0 z-sticky h-control-xl bg-background"
    >
      {children}
    </div>
  )
}

export function BoardSpace({
  ref,
  horizontal,
}: {
  ref: Ref<HTMLDivElement>
  horizontal: boolean
}) {
  return (
    <div
      aria-hidden="true"
      ref={ref}
      className={
        horizontal ? 'w-(--spacer-width) shrink-0' : 'h-(--grid-height)'
      }
    />
  )
}

type BoardFocus = {
  active: boolean
  focusRef: FocusRef
  returnRef?: Ref<HTMLElement> | undefined
  onFocus: () => void
  onBlur: () => void
}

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

export function BoardTrack({ ref, children }: Part) {
  return (
    <div ref={ref} className="relative h-(--grid-height)">
      {children}
    </div>
  )
}

type Press = (mode: 'open' | 'toggle' | 'extend') => void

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

function Card({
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
      )
      return
    }
    setPointer(event.pointerId)
  }
  function context(event: MouseEvent) {
    const gesture = commands?.get()
    if (!gesture) return
    event.preventDefault()
    if (moving === undefined) gesture.context(card)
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

export function BoardOption({
  ref,
  flow,
  dragging,
  moving,
  menu,
  id,
  index,
  count,
  selected,
  opened,
  active,
  showCheckbox,
  card,
  loadingLabel,
  unassignedLabel,
  pending,
  onPress,
}: {
  ref: Ref<HTMLDivElement>
  flow: boolean
  dragging: boolean
  moving: string | undefined
  menu: BoardMoveMenu | undefined
  id: string
  index: number
  count: number
  selected: boolean
  opened: boolean
  active: boolean
  showCheckbox: boolean
  card: BoardCardData | undefined
  loadingLabel: string
  unassignedLabel: string
  pending: boolean
  onPress: Press
}) {
  return (
    <WindowPart
      role={roles.card}
      flow={flow}
      loading={card === undefined}
      opened={opened}
      ref={ref}
      id={id}
      index={index}
      active={active}
      label={card ? undefined : loadingLabel}
      count={count}
      selected={selected}
    >
      {card ? (
        <Card
          card={card}
          dragging={dragging}
          moving={moving}
          selected={selected}
          showCheckbox={showCheckbox}
          pending={pending}
          unassignedLabel={unassignedLabel}
          onPress={onPress}
        />
      ) : (
        <Placeholder />
      )}
      {menu && <MoveMenu menu={menu} />}
    </WindowPart>
  )
}

export type BoardMoveMenu = {
  label: string
  current: string | undefined
  columns: readonly BoardColumnData[]
  reason: (id: string) => string | undefined
  choose: (id: string) => void
  close: () => void
  up?: string | undefined
  down?: string | undefined
  step: (direction: number) => void
  canStep: (direction: number) => boolean
}

function MoveMenu({ menu }: { menu: BoardMoveMenu }) {
  const { host } = useScope()
  const anchor = useRef<HTMLSpanElement>(null)
  const [initial, setInitial] = useState<HTMLDivElement | null>(null)
  const first = menu.columns.find(
    ({ id }) => id !== menu.current && menu.reason(id) === undefined,
  )
  const canUp = menu.up !== undefined && menu.canStep(-1)
  const canDown = menu.down !== undefined && menu.canStep(1)
  // The board opens this menu without a trigger. Base UI takes over on focus.
  useLayoutEffect(() => {
    initial?.focus()
  }, [initial])
  function change(open: boolean, details: Menu.Root.ChangeEventDetails) {
    if (!open && details.reason !== 'item-press') menu.close()
  }
  function destination({ id, title, mark }: BoardColumnData) {
    const reason = menu.reason(id)
    function choose() {
      menu.choose(id)
    }
    return (
      <MenuAction
        key={id}
        ref={id === first?.id ? setInitial : undefined}
        mark={<ColumnMark mark={mark} />}
        description={reason}
        current={id === menu.current}
        disabled={id === menu.current || reason !== undefined}
        onSelect={choose}
      >
        {title}
      </MenuAction>
    )
  }
  function up() {
    menu.step(-1)
  }
  function down() {
    menu.step(1)
  }
  function contain(event: KeyboardEvent) {
    event.stopPropagation()
  }
  return (
    <Menu.Root open onOpenChange={change}>
      <span
        aria-hidden="true"
        ref={anchor}
        className="pointer-events-none absolute inset-0"
      />
      <Menu.Portal container={host}>
        <Menu.Positioner
          anchor={anchor}
          align="start"
          sideOffset={6}
          className="z-popover"
        >
          <Menu.Popup
            aria-label={menu.label}
            finalFocus={false}
            onKeyDown={contain}
            className={popupSurface({ kind: 'menu' })}
          >
            <MenuGroup label={menu.label}>
              {menu.columns.map(destination)}
            </MenuGroup>
            {menu.up !== undefined && menu.down !== undefined && (
              <>
                <MenuSeparator />
                <MenuAction
                  ref={!first && canUp ? setInitial : undefined}
                  disabled={!canUp}
                  onSelect={up}
                >
                  {menu.up}
                </MenuAction>
                <MenuAction
                  ref={!first && !canUp && canDown ? setInitial : undefined}
                  disabled={!canDown}
                  onSelect={down}
                >
                  {menu.down}
                </MenuAction>
              </>
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}

const overlay = cva(
  'pointer-events-none fixed top-0 left-0 w-(--spacer-width) translate-x-(--board-x) translate-y-(--board-y)',
  {
    variants: {
      kind: {
        picture: 'z-popover rounded-md shadow-overlay',
        line: 'z-popover h-0.5 rounded-xs bg-ring',
      },
    },
  },
)

export function BoardIndicator({
  ref,
  sorted,
}: {
  ref: Ref<HTMLDivElement>
  sorted: boolean
}) {
  if (sorted)
    return (
      <div
        ref={ref}
        aria-hidden="true"
        data-board-drop="sorted"
        className="pointer-events-none fixed z-sticky rounded-lg border-2 border-ring"
      />
    )
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-board-drop="line"
      className={overlay({ kind: 'line' })}
    />
  )
}

export function BoardPicture({
  ref,
  card,
  count,
  selected,
  unassignedLabel,
  hint,
}: {
  ref: Ref<HTMLDivElement>
  card: BoardCardData
  count: number
  selected: boolean
  unassignedLabel: string
  hint: string | undefined
}) {
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-board-picture=""
      className={overlay({ kind: 'picture' })}
    >
      <Card
        card={card}
        selected={selected}
        showCheckbox={selected}
        pending={false}
        unassignedLabel={unassignedLabel}
      />
      {count > 1 && (
        <span className="absolute -top-2 -right-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-2 text-caption font-medium text-primary-foreground tabular-nums">
          {count}
        </span>
      )}
      {hint !== undefined && (
        <span
          data-board-hint=""
          className="absolute top-full left-0 mt-2 rounded-sm bg-tooltip px-2 py-1 text-caption wrap-anywhere text-tooltip-foreground shadow-raised"
        >
          {hint}
        </span>
      )}
    </div>
  )
}
