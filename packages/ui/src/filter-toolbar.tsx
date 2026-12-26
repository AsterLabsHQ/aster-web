import type { IconName } from '@aster/ui/icons'
import { Popover } from '@base-ui/react/popover'
import { Toolbar } from '@base-ui/react/toolbar'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { button } from './controls'
import {
  ChipProbe,
  ChipControl,
  chipName,
  type FilterChipProps,
} from './filter-chip'
import { Glyph } from './glyph'
import { ToolbarIcon } from './icon-button'
import { Probe, useMeasuredList } from './measured-list'
import { PopoverContent } from './popover'
import { SearchInput, type SearchFieldProps } from './search-field'
import { Spinner } from './spinner'
import { TooltipPortal } from './tooltip'
import { useDelayedBusy } from './use-delayed-value'
import { useWidth, useMeasurements } from './use-width'

type ActionKind = 'action' | 'sort' | 'group'
export type FilterToolbarTarget =
  { kind: ActionKind | 'more' } | { kind: 'chip'; id: string }

export type FilterToolbarProps = {
  label: string
  sort: FilterToolbarProps['action']
  // Left out when nothing can be grouped.
  group?: FilterToolbarProps['action'] | undefined
  action: {
    label: string
    accessibleLabel: string
    count: string
    icon: IconName
    busyLabel?: string | undefined
  }
  chips: readonly (FilterChipProps & { id: string })[]
  separator?: string | undefined
  overflowLabel: (hidden: number) => string
  overflowText: (hidden: number) => string
  search: SearchFieldProps
  trailing?: ReactNode
  active: FilterToolbarTarget | null
  onActiveChange: (target: FilterToolbarTarget | null) => void
  children: ReactNode
}

function useToolbarWidth() {
  const { widths, report } = useMeasurements<'frame' | 'limit'>()
  const root = useWidth('frame', report)
  const limit = useWidth('limit', report)
  const width = widths.get('frame')
  const threshold = widths.get('limit')
  return {
    root,
    limit,
    narrow: width !== undefined && threshold !== undefined && width < threshold,
  }
}

const small = button({ size: 'sm', variant: 'ghost' })

export function FilterToolbar({
  label,
  action,
  sort,
  group,
  chips,
  separator,
  overflowLabel,
  overflowText,
  search,
  trailing,
  active,
  onActiveChange,
  children,
}: FilterToolbarProps) {
  const busy = useDelayedBusy(action.busyLabel !== undefined)
  const { root, limit, narrow } = useToolbarWidth()
  const { frame, report, count } = useMeasuredList(chips.length)
  const [searching, setSearching] = useState(false)
  const [moveSearch, setMoveSearch] = useState(false)
  const expanded = narrow && (searching || search.value !== '')
  const collapsed = narrow && !expanded
  const first = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const icon = useRef<HTMLButtonElement>(null)
  const more = useRef<HTMLButtonElement>(null)
  const adjacent = useRef<HTMLButtonElement>(null)
  const hidden = chips.length - count
  // Keep the full panel anchored to the first action as edits move or remove the overflow button.
  const [fromMore, setFromMore] = useState(false)
  if (active && fromMore !== (active.kind === 'more'))
    setFromMore(active.kind === 'more')
  const [returnIndex, setReturnIndex] = useState<number>()
  const [focused, setFocused] = useState<
    'more' | 'search' | { id: string; index: number }
  >()
  const [edited, setEdited] = useState<{ index: number; id: string }>()
  if (active?.kind === 'chip') {
    const index = chips.findIndex((item) => item.id === active.id)
    if (index >= 0 && (edited?.id !== active.id || edited.index !== index))
      setEdited({ index, id: active.id })
  } else if (edited) {
    setEdited(undefined)
    if (!chips.some((item) => item.id === edited.id))
      setReturnIndex(edited.index)
  }

  if (
    typeof focused === 'object' &&
    active === null &&
    returnIndex === undefined &&
    !chips.some((chip) => chip.id === focused.id)
  )
    setReturnIndex(focused.index)
  const target =
    returnIndex === undefined ? undefined : Math.min(count - 1, returnIndex)
  useLayoutEffect(() => {
    if (focused === undefined || active !== null || returnIndex !== undefined)
      return
    if (focused === 'search') {
      if (!collapsed) input.current?.focus()
    } else if (focused === 'more') {
      if (hidden === 0) first.current?.focus()
    } else {
      const index = chips.findIndex((chip) => chip.id === focused.id)
      if (index >= count) more.current?.focus()
    }
  }, [focused, active, chips, hidden, count, returnIndex, collapsed])
  useLayoutEffect(() => {
    if (returnIndex !== undefined) {
      const next = adjacent.current ?? first.current
      next?.focus()
    }
  }, [returnIndex])
  useLayoutEffect(() => {
    if (moveSearch) {
      const next = collapsed ? icon : input
      next.current?.focus()
    }
  }, [collapsed, moveSearch])
  function openSearch() {
    setSearching(true)
    setMoveSearch(true)
  }
  function exit() {
    setSearching(false)
    if (narrow) setMoveSearch(true)
    else first.current?.focus()
  }
  function blur() {
    setSearching(false)
  }
  function focusSearch() {
    setMoveSearch(false)
    setSearching(true)
    setFocused(undefined)
  }
  function focusIcon() {
    setMoveSearch(false)
    setFocused('search')
  }
  function key(event: KeyboardEvent) {
    if (event.key === 'Home') first.current?.focus()
    else if (event.key === 'End') (collapsed ? icon : input).current?.focus()
    else return
    event.preventDefault()
  }

  function openFilter() {
    onActiveChange({ kind: 'action' })
  }
  function openSort() {
    onActiveChange({ kind: 'sort' })
  }
  function openGroup() {
    onActiveChange({ kind: 'group' })
  }
  function openMore() {
    onActiveChange({ kind: 'more' })
  }
  function focusMore() {
    setFocused('more')
  }
  function focusFirst() {
    setReturnIndex(undefined)
    setFocused(undefined)
  }
  function leave() {
    setFocused(undefined)
  }
  function changeOpen(open: boolean) {
    if (!open) onActiveChange(null)
  }
  function gap(index: number) {
    if (index === 0) return null
    return separator === undefined ? (
      <span className="w-1 shrink-0" />
    ) : (
      <span className="px-1.5 text-body text-muted-foreground">
        {separator}
      </span>
    )
  }
  const currentChip =
    active?.kind === 'chip'
      ? chips.find((chip) => chip.id === active.id)
      : undefined
  function renderChip(
    chip: FilterToolbarProps['chips'][number],
    index: number,
  ) {
    function edit() {
      onActiveChange({ kind: 'chip', id: chip.id })
    }
    function focus() {
      setReturnIndex(undefined)
      setFocused({ id: chip.id, index })
    }
    function remove() {
      setReturnIndex(index)
      chip.onRemove()
    }
    return (
      <Fragment key={chip.id}>
        {gap(index)}
        <ChipControl
          chip={chip}
          toolbar={{
            attach: target === index ? adjacent : null,
            onFocus: focus,
            onClick: edit,
            onRemove: remove,
          }}
        />
      </Fragment>
    )
  }
  const [last, setLast] = useState<ActionKind>('action')
  const kind =
    active === null
      ? last
      : active.kind === 'sort' || active.kind === 'group'
        ? active.kind
        : 'action'
  if (kind !== last) setLast(kind)
  const current =
    (kind === 'sort' ? sort : kind === 'group' ? group : undefined) ?? action
  function trigger(
    item: FilterToolbarProps['action'],
    openAction: () => void,
    primary = false,
  ) {
    return (
      <Tooltip.Root disabled={!narrow}>
        <Tooltip.Trigger
          render={
            <Popover.Trigger
              onClick={openAction}
              render={
                <Toolbar.Button
                  ref={primary ? first : undefined}
                  onFocus={focusFirst}
                  aria-label={item.accessibleLabel}
                  className={
                    item.count !== ''
                      ? button({ size: 'sm', variant: 'selected' })
                      : small
                  }
                >
                  {primary && busy && item.busyLabel !== undefined ? (
                    <Spinner size="sm" label={item.busyLabel} />
                  ) : (
                    <Glyph name={item.icon} size="sm" />
                  )}
                  {!narrow && <span>{item.label} </span>}
                  {item.count !== '' && (
                    <span className="tabular-nums">{item.count}</span>
                  )}
                </Toolbar.Button>
              }
            />
          }
        />
        {narrow && <TooltipPortal content={item.accessibleLabel} />}
      </Tooltip.Root>
    )
  }
  const triggers = group ? [action, sort, group] : [action, sort]
  return (
    <div className="relative flex h-control-xl min-w-0 items-center gap-2">
      <div
        className="invisible absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        {/* The labels, the button for the filters without room and a short search. */}
        <div ref={limit} className="w-max">
          <div className="w-toolbar" />
          <div className="flex items-center gap-2 whitespace-nowrap">
            {triggers.map((item) => (
              <Fragment key={item.icon}>
                <span className={small}>
                  <Glyph name={item.icon} size="sm" />
                  <span>{item.label} </span>
                  {item.count !== '' && (
                    <span className="tabular-nums">{item.count}</span>
                  )}
                </span>
              </Fragment>
            ))}
            {chips.length > 0 && (
              <span className={small}>{overflowText(chips.length)}</span>
            )}
            <span className="w-24" />
          </div>
        </div>
      </div>
      <Popover.Root open={active !== null} onOpenChange={changeOpen}>
        <Toolbar.Root
          ref={root}
          aria-label={label}
          className="flex min-w-0 flex-1 items-center gap-2 whitespace-nowrap"
          onKeyDown={key}
          onBlurCapture={leave}
        >
          {trigger(action, openFilter, true)}
          {trigger(sort, openSort)}
          {group && trigger(group, openGroup)}
          {!expanded && (
            <div
              ref={frame}
              className="relative flex min-w-0 flex-1 items-center"
            >
              <div
                aria-hidden="true"
                className="invisible absolute inset-0 overflow-hidden"
              >
                {chips.map((chip, i) => (
                  <Fragment
                    key={JSON.stringify([
                      chip.id,
                      chip.field,
                      chip.text,
                      chips.length,
                      i,
                      separator,
                      overflowText(i + 1),
                    ])}
                  >
                    <Probe slot={i} report={report}>
                      <span className="flex items-center">
                        {gap(i)}
                        <ChipProbe chip={chip} />
                      </span>
                    </Probe>
                    <Probe slot={-i - 1} report={report}>
                      <span className="flex items-center">
                        {gap(chips.length - i - 1)}
                        <span className={small}>{overflowText(i + 1)}</span>
                      </span>
                    </Probe>
                  </Fragment>
                ))}
              </div>
              {chips.slice(0, count).map(renderChip)}
              {hidden > 0 && (
                <>
                  {gap(count)}
                  <Popover.Trigger
                    onClick={openMore}
                    render={
                      <Toolbar.Button
                        ref={more}
                        onFocus={focusMore}
                        className={small}
                        aria-label={overflowLabel(hidden)}
                      >
                        {overflowText(hidden)}
                      </Toolbar.Button>
                    }
                  />
                </>
              )}
            </div>
          )}
          {collapsed ? (
            <ToolbarIcon
              icon="Search"
              label={search.label}
              attach={icon}
              disabled={false}
              onClear={openSearch}
              onFocus={focusIcon}
            />
          ) : (
            <SearchInput
              field={search}
              toolbar={{
                attach: input,
                expanded,
                onFocus: focusSearch,
                onExit: exit,
                onEmptyBlur: blur,
              }}
            />
          )}
        </Toolbar.Root>
        <PopoverContent
          title={currentChip ? chipName(currentChip) : current.label}
          anchor={fromMore ? first : undefined}
          finalFocus={fromMore && hidden === 0 ? first : undefined}
          initialFocus={false}
          titleHidden
          side="bottom"
          align="start"
          size={kind === 'action' ? 'panel' : 'order'}
        >
          {children}
        </PopoverContent>
      </Popover.Root>
      {trailing}
    </div>
  )
}
