import type { OptionHue, WorkItemType } from '@aster/tokens'
import type { IconName } from '@aster/ui/icons'
import { Fieldset } from '@base-ui/react/fieldset'
import { Button } from '@base-ui/react/button'
import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { StatusDot } from './badge'
import {
  CellAvatar,
  CellValue,
  type CellContent,
  type GridPerson,
} from './cell-value'
import { CheckboxControl } from './checkbox'
import { Glyph } from './glyph'
import { BulkSpace, GridValue } from './grid-parts'
import { useHoverGuard } from './hover-guard'
import { IconButtonControl } from './icon-button'
import { useDensity, useScope } from './scope'
import { Skeleton } from './skeleton'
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
    | undefined
  readonly count: number
  readonly limit?: number | undefined
  readonly collapsed: boolean
  readonly addable: boolean
}

export type BoardFact = Exclude<
  CellContent,
  { kind: 'link' } | { kind: 'empty' }
>

export type BoardCardData = {
  readonly id: string
  readonly key: string
  readonly title: string
  readonly type: WorkItemType
  readonly priority?:
    { readonly label: string; readonly hue: OptionHue } | undefined
  readonly facts: readonly BoardFact[]
  readonly person?: GridPerson | undefined
  readonly note?:
    | { readonly text: string; readonly tone?: 'destructive' | 'warning' }
    | undefined
  readonly agentText?: string | undefined
}

export type BoardLabels = {
  readonly loading: string
  readonly empty: string
  readonly count: (count: number, limit?: number) => string
  readonly overLimit: (count: string) => string
  readonly add: (title: string) => string
  readonly collapse: (title: string) => string
  readonly expand: (title: string) => string
}

type Part = { ref: Ref<HTMLDivElement>; children: ReactNode }
const titles = createContext<ReturnType<
  typeof Tooltip.createHandle<string>
> | null>(null)

function titleClipped(element: Element) {
  return element.scrollHeight > element.clientHeight
}

const cardSpace = cva('w-full', {
  variants: {
    density: { compact: 'pb-1.5', comfortable: 'pb-2' },
    loading: { true: 'h-(--grid-height) overflow-hidden' },
    position: { true: 'absolute top-0 translate-y-(--row-y)' },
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
      <Skeleton shape="text" size="sm" />
      <div className="w-2/3">
        <Skeleton shape="text" size="md" />
      </div>
      <Skeleton shape="circle" size="sm" />
    </div>
  )
}

export function BoardFrame({
  label,
  ref,
  onKeyDown,
  trackRef,
  expandedRef,
  collapsedRef,
  insetRef,
  estimateRef,
  bulkProbe,
  children,
  bulk,
}: Part & {
  label: string
  onKeyDown: (event: KeyboardEvent) => void
  trackRef: Ref<HTMLDivElement>
  expandedRef: Ref<HTMLDivElement>
  collapsedRef: Ref<HTMLDivElement>
  insetRef: Ref<HTMLDivElement>
  estimateRef: Ref<HTMLDivElement>
  bulkProbe?: Ref<HTMLDivElement> | undefined
  bulk?: ReactNode
}) {
  const density = useDensity()
  const [handle] = useState(() => Tooltip.createHandle<string>())
  const { scrolled, dismissHover, onPointerMove, cancelStaleHover } =
    useHoverGuard()
  function show(open: boolean, details: Tooltip.Root.ChangeEventDetails) {
    if (cancelStaleHover(open, details)) return
    if (open && (!details.trigger || !titleClipped(details.trigger)))
      details.cancel()
  }
  useLayoutEffect(() => {
    if (scrolled && handle.isOpen) handle.close()
  }, [scrolled, handle])
  return (
    <div className="relative h-full min-w-0">
      <Fieldset.Root
        onKeyDown={onKeyDown}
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
          onPointerMove={onPointerMove}
          onScrollCapture={dismissHover}
          className="absolute inset-0 overflow-x-auto overflow-y-hidden"
        >
          <titles.Provider value={handle}>
            <div ref={trackRef} className="relative h-full w-(--spacer-width)">
              {children}
            </div>
          </titles.Provider>
        </div>

        <Tooltip.Root handle={handle} onOpenChange={show}>
          {({ payload }) =>
            typeof payload === 'string' ? (
              <TooltipPortal content={payload} />
            ) : null
          }
        </Tooltip.Root>
      </Fieldset.Root>
      {bulk}
    </div>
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
  }
}

const roles = { column: 'listbox', card: 'option' } as const
type WindowPartProps = Part &
  (
    | {
        role: 'listbox'
        label: string
        active: boolean
        activeDescendant: string | undefined
        onFocus: () => void
        onBlur: () => void
      }
    | {
        role: 'option'
        label: string | undefined
        loading: boolean
        active: boolean
        selected: boolean
        count: number
        index: number
        id: string
      }
  )

function WindowPart(part: WindowPartProps) {
  const density = useDensity()
  const loading = part.role === roles.card && part.loading
  if (part.role === 'listbox')
    return (
      <div
        role={part.role}
        ref={part.ref}
        data-aster-scroll=""
        data-board-list=""
        className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto"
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
      ref={part.ref}
      id={part.id}
      data-index={part.index}
      data-active={part.active ? '' : undefined}
      aria-label={part.label}
      aria-posinset={part.index + 1}
      aria-setsize={part.count}
      aria-selected={part.selected}
      className={cardSpace({ density, position: true, loading })}
    >
      {part.children}
    </div>
  )
}

export function BoardColumnFrame({
  ref,
  scrollRef,
  focusRef,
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
  scrollRef: (element: HTMLDivElement | null) => void
  focusRef: (focus: (() => void) | null) => void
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
  const over = limit !== undefined && count > limit
  const number = labels.count(count, limit)
  const name = [title, over ? labels.overLimit(number) : number].join(' ')
  const badge = (
    <span
      className={
        over
          ? 'shrink-0 text-caption whitespace-nowrap text-warning-text tabular-nums'
          : 'shrink-0 text-caption whitespace-nowrap text-muted-foreground tabular-nums'
      }
    >
      {number}
    </span>
  )
  const tabIndex = active ? 0 : -1
  const [inside, setInside] = useState(false)
  const headerTabIndex = active && inside ? 0 : -1
  function bindElement(element: HTMLElement | null) {
    focusRef(
      element
        ? () => {
            element.focus({ preventScroll: true })
          }
        : null,
    )
  }

  function attachList(element: HTMLDivElement | null) {
    scrollRef(element)
    if (!empty) bindElement(element)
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
  function headerKey(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation()
  }
  return (
    <div
      ref={ref}
      className="pointer-events-none absolute top-0 left-0 h-full w-(--spacer-width)"
    >
      {collapsed ? (
        <Button
          ref={bindElement}
          onFocus={listFocus}
          onBlur={blur}
          tabIndex={tabIndex}
          onClick={onToggle}
          onKeyDown={headerKey}
          className="pointer-events-auto absolute top-0 left-full flex h-full w-11 cursor-pointer flex-col items-center gap-2 rounded-md bg-card py-3 font-medium hover:bg-accent focus-visible:-outline-offset-2"
        >
          <span className="sr-only">{labels.expand(name)}</span>
          <ColumnMark mark={mark} />
          <span
            aria-hidden="true"
            data-board-vertical=""
            className="flex min-h-0 items-center gap-2"
          >
            {badge}
            <span className="truncate">{title}</span>
          </span>
        </Button>
      ) : (
        <div className="pointer-events-auto absolute top-0 left-full flex h-full w-72 flex-col">
          <div className="flex h-control-xl shrink-0 items-center gap-2 px-1">
            <ColumnMark mark={mark} />
            <span className="truncate font-medium">{title}</span>
            {badge}
            <div className="ml-auto flex shrink-0 items-center">
              {addable && onAdd && (
                <IconButtonControl
                  tabIndex={headerTabIndex}
                  onFocus={headerFocus}
                  onBlur={blur}
                  onKeyDown={headerKey}
                  action={{
                    icon: 'Plus',
                    label: labels.add(title),
                    onClick: onAdd,
                  }}
                />
              )}
              <IconButtonControl
                tabIndex={empty ? tabIndex : headerTabIndex}
                onFocus={headerFocus}
                onBlur={blur}
                onKeyDown={headerKey}
                attach={empty ? bindElement : null}
                action={{
                  icon: 'ChevronRight',
                  label: labels.collapse(empty ? name : title),
                  onClick: onToggle,
                }}
              />
            </div>
          </div>
          {empty ? (
            <div className="py-3 text-center text-muted-foreground">
              {labels.empty}
            </div>
          ) : (
            <WindowPart
              ref={attachList}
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
      selected: { true: 'bg-selected', false: 'border-border bg-card' },
      theme: { light: '', dark: '' },
    },
    compoundVariants: [
      { selected: true, theme: 'light', class: 'border-primary' },
      { selected: true, theme: 'dark', class: 'border-selected-foreground' },
    ],
  },
)

function Fact({ fact }: { fact: BoardFact }) {
  return (
    <div className="flex max-w-full min-w-0 items-center gap-1">
      <CellValue cell={fact} />
    </div>
  )
}

function Card({
  card,
  selected,
  showCheckbox,
  onPress,
}: {
  card: BoardCardData
  selected: boolean
  showCheckbox: boolean
  onPress: Press
}) {
  const handle = useContext(titles)
  const density = useDensity()
  const { theme } = useScope()
  const [pointer, setPointer] = useState<number>()
  if (!handle) throw Error('BOARD_FRAME_REQUIRED')
  const { priority, facts, agentText, person, note } = card
  function press(event: PointerEvent) {
    if (event.button !== 0) return
    event.preventDefault()
    setPointer(event.pointerId)
  }
  function cancel() {
    setPointer(undefined)
  }
  function release(event: PointerEvent) {
    if (event.button !== 0 || pointer !== event.pointerId) return
    cancel()
    onPress(
      event.shiftKey
        ? 'extend'
        : event.ctrlKey || event.metaKey
          ? 'toggle'
          : 'open',
    )
  }
  function toggle(shift: boolean) {
    onPress(shift ? 'extend' : 'toggle')
  }
  function keepFocus(event: PointerEvent) {
    event.stopPropagation()
    event.preventDefault()
  }
  return (
    <div
      data-board-card=""
      className={surface({ selected, density, theme })}
      onPointerDown={press}
      onPointerUp={release}
      onPointerCancel={cancel}
    >
      <div className="flex h-6 items-center gap-1.5 text-caption text-muted-foreground tabular-nums">
        <span
          aria-hidden="true"
          className="inline-flex size-6 shrink-0 items-center justify-center"
        >
          {!showCheckbox && (
            <span className="inline-flex group-hover:hidden">
              <TypeIcon type={card.type} size="sm" />
            </span>
          )}
          <span
            onPointerDown={keepFocus}
            onPointerUp={keepFocus}
            className={
              showCheckbox ? 'inline-flex' : 'hidden group-hover:inline-flex'
            }
          >
            <CheckboxControl
              options={{
                inGrid: true,
                labelHidden: true,
                label: card.key,
                checked: selected,
              }}
              onGridToggle={toggle}
            />
          </span>
        </span>
        <span className="min-w-0 flex-1 truncate">{card.key}</span>
        {priority && (
          <span aria-hidden="true" className="inline-flex min-w-0">
            <Tag hue={priority.hue}>{priority.label}</Tag>
          </span>
        )}
      </div>
      <Tooltip.Trigger
        render={<span />}
        tabIndex={-1}
        handle={handle}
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
          {person && (
            <div className="flex min-w-0 items-center gap-1.5">
              <CellAvatar person={person} />
              <span className="truncate">{person.name}</span>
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
  id,
  index,
  count,
  selected,
  active,
  showCheckbox,
  card,
  loadingLabel,
  onPress,
}: {
  ref: Ref<HTMLDivElement>
  id: string
  index: number
  count: number
  selected: boolean
  active: boolean
  showCheckbox: boolean
  card: BoardCardData | undefined
  loadingLabel: string
  onPress: Press
}) {
  return (
    <WindowPart
      role={roles.card}
      loading={card === undefined}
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
          selected={selected}
          showCheckbox={showCheckbox}
          onPress={onPress}
        />
      ) : (
        <Placeholder />
      )}
    </WindowPart>
  )
}
