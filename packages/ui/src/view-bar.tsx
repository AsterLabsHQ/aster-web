import { ChevronDown, Plus, TriangleAlert, User } from '@aster/ui/icons'
import { Popover } from '@base-ui/react/popover'
import { Tabs } from '@base-ui/react/tabs'
import { Tooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { cn } from './cn'
import { useRequestedFocus } from './form-control'
import { Probe } from './measured-list'
import type { Choice } from './picker-items'
import { PopoverContent } from './popover'
import { SearchList, type SearchListProps } from './search-select'
import { TooltipPortal } from './tooltip'
import { useClippedText } from './use-clipped-text'
import { useMeasurements, useWidth } from './use-width'
import { fitViews, type ViewBarItem as View } from './view-bar-fit'

export type ViewBarProps = {
  readonly items: readonly View[]
  readonly value: string
  readonly onValueChange: (id: string) => void
  readonly onCreate?: (() => void) | undefined
  readonly focusRequest?: object | undefined
  readonly actions?: ReactNode
  readonly labels: {
    readonly label: string
    readonly more: string
    readonly create: string
    readonly personal: string
    readonly stale: string
    readonly search: SearchListProps['labels']
  }
  readonly children: ReactNode
}

type Labels = ViewBarProps['labels']

const tab =
  'inline-flex h-control-sm max-w-60 min-w-6 cursor-pointer items-center gap-1.5 rounded-sm px-2.5 text-body whitespace-nowrap text-muted-foreground hover:bg-accent data-active:bg-muted data-active:font-medium data-active:text-foreground data-active:hover:bg-muted-hover motion-safe:transition-colors motion-safe:duration-fast'
const more =
  'inline-flex h-control-sm shrink-0 cursor-pointer items-center gap-1 rounded-sm px-2.5 text-body whitespace-nowrap text-muted-foreground hover:bg-accent hover:text-foreground motion-safe:transition-colors motion-safe:duration-fast'

function ViewName({ item }: { item: View }) {
  return (
    <>
      {item.personal === true && <User size="xs" />}
      <span className="min-w-0 truncate">{item.name}</span>
      {item.stale === true && <TriangleAlert size="sm" />}
    </>
  )
}

function fullName(item: View, labels: Labels) {
  return [
    item.name,
    item.personal === true && labels.personal,
    item.stale === true && labels.stale,
  ]
    .filter(Boolean)
    .join(' ')
}

function option(item: View, labels: Labels): Choice {
  return {
    kind: 'option',
    id: item.id,
    label: fullName(item, labels),
    icon:
      item.stale === true
        ? 'TriangleAlert'
        : item.personal === true
          ? 'User'
          : undefined,
  }
}

// APG Tabs with manual activation. More uses the same searchable combobox
// as the field list, outside the roving tab stop.
export function ViewBar({
  items,
  value,
  onValueChange,
  onCreate,
  focusRequest,
  actions,
  labels,
  children,
}: ViewBarProps) {
  const { widths, report } = useMeasurements<number | null>()
  const frame = useWidth(null, report)
  const { visible, hidden } = fitViews(items, value, widths)
  const active = useRequestedFocus<HTMLButtonElement>(focusRequest)
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState(false)
  const [focused, setFocused] = useState<string | null>()
  const lostFocus =
    focused === null
      ? hidden.length === 0
      : focused !== undefined && !visible.some((item) => item.id === focused)
  if (open && hidden.length === 0) {
    setOpen(false)
    setFocused(null)
  }
  useLayoutEffect(() => {
    if (lostFocus) active.current?.focus()
  }, [active, lostFocus])

  function select(next: unknown) {
    if (typeof next === 'string' && next !== value) onValueChange(next)
  }
  function changeOpen(next: boolean) {
    if (next) setPicked(false)
    setOpen(next)
  }
  function choose(item: Choice) {
    setPicked(true)
    setOpen(false)
    onValueChange(item.id)
  }
  function leave() {
    setFocused(undefined)
  }
  function focusMore() {
    setFocused(null)
  }
  function renderTab(item: View, index: number) {
    const name = fullName(item, labels)
    function focus() {
      setFocused(item.id)
    }
    return (
      <Tabs.Tab
        key={item.id}
        ref={item.id === value ? active : undefined}
        value={item.id}
        aria-label={name}
        title={name}
        onFocus={focus}
        onBlur={leave}
        className={cn(tab, index === 0 && 'shrink-0')}
      >
        <ViewName item={item} />
      </Tabs.Tab>
    )
  }
  const moreLabel = (
    <>
      {labels.more}
      <ChevronDown size="sm" />
    </>
  )
  return (
    <Tabs.Root
      value={value}
      onValueChange={select}
      className="flex h-full min-h-0 min-w-0 flex-col"
    >
      <div className="flex h-control-xl min-w-0 shrink-0 items-center gap-1 border-b border-border-subtle bg-card px-4">
        <div
          ref={frame}
          className="relative flex min-w-0 flex-1 items-center gap-1"
        >
          <div
            aria-hidden="true"
            className="invisible absolute size-0 overflow-hidden"
          >
            {items.map((item, index) => (
              <Probe key={item.id} slot={index} report={report}>
                {index !== 0 && <span />}
                <span
                  data-active={item.id === value ? '' : undefined}
                  className={tab}
                >
                  <ViewName item={item} />
                </span>
              </Probe>
            ))}
            <Probe slot={-1} report={report}>
              <span />
              <span className={more}>{moreLabel}</span>
            </Probe>
          </div>
          <Tabs.List aria-label={labels.label} className="flex min-w-0 gap-1">
            {visible.map(renderTab)}
          </Tabs.List>
          {hidden.length > 0 && (
            <Popover.Root open={open} onOpenChange={changeOpen}>
              <Popover.Trigger
                onFocus={focusMore}
                onBlur={leave}
                className={more}
              >
                {moreLabel}
              </Popover.Trigger>
              <PopoverContent
                titleHidden
                title={labels.more}
                initialFocus={false}
                finalFocus={picked ? active : undefined}
              >
                <SearchList
                  label={labels.label}
                  labels={labels.search}
                  items={hidden.map((item) => option(item, labels))}
                  onValueChange={choose}
                />
              </PopoverContent>
            </Popover.Root>
          )}
        </div>
        {actions}
        {onCreate && (
          <Tooltip.Root>
            <Tooltip.Trigger
              type="button"
              aria-label={labels.create}
              onClick={onCreate}
              className="inline-flex size-control-sm shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground motion-safe:transition-colors motion-safe:duration-fast"
            >
              <Plus size="sm" />
            </Tooltip.Trigger>
            <TooltipPortal content={labels.create} />
          </Tooltip.Root>
        )}
      </div>
      <Tabs.Panel
        value={value}
        tabIndex={-1}
        className="min-h-0 min-w-0 flex-1"
      >
        {children}
      </Tabs.Panel>
    </Tabs.Root>
  )
}

const quickChip = cva(
  'inline-flex h-control-sm max-w-full min-w-6 shrink-0 cursor-pointer items-center rounded-sm border px-2 text-body whitespace-nowrap focus-visible:-outline-offset-2 motion-safe:transition-colors motion-safe:duration-fast',
  {
    variants: {
      pressed: {
        true: 'border-selected-foreground bg-selected text-selected-foreground hover:bg-selected-hover',
        false:
          'border-transparent bg-muted text-foreground hover:bg-muted-hover',
      },
    },
  },
)

type QuickFilter = Pick<View, 'id' | 'name'>

function QuickChip({
  item,
  pressed,
  onToggle,
}: {
  item: QuickFilter
  pressed: boolean
  onToggle: (id: string) => void
}) {
  const { room, clipped, probe } = useClippedText(item.name)
  function toggle() {
    onToggle(item.id)
  }
  return (
    <Tooltip.Root disabled={!clipped}>
      <Tooltip.Trigger
        type="button"
        aria-pressed={pressed}
        onClick={toggle}
        className={quickChip({ pressed })}
      >
        <span ref={room} className="relative min-w-0 truncate">
          {probe}
          {item.name}
        </span>
      </Tooltip.Trigger>
      {clipped && <TooltipPortal content={item.name} />}
    </Tooltip.Root>
  )
}

// APG toggle buttons. The group scrolls natively beside the search field.
export function QuickFilterChips({
  label,
  items,
  selected,
  onToggle,
}: {
  readonly label: string
  readonly items: readonly QuickFilter[]
  readonly selected: readonly string[]
  readonly onToggle: (id: string) => void
}) {
  if (!items.length) return null
  return (
    <fieldset
      aria-label={label}
      data-aster-scroll=""
      className="flex h-control-xl max-w-1/3 min-w-0 items-center gap-1 overflow-x-auto overflow-y-hidden"
    >
      {items.map((item) => (
        <QuickChip
          key={item.id}
          item={item}
          pressed={selected.includes(item.id)}
          onToggle={onToggle}
        />
      ))}
    </fieldset>
  )
}
