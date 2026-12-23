import type { OptionHue } from '@aster/tokens'
import {
  ArrowUp,
  Calendar,
  ChevronDown,
  ChevronRight,
  CircleAlert,
  Pencil,
} from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { TooltipPortal } from './tooltip'
import { cva } from 'class-variance-authority'
import { cn } from './cn'
import {
  type ComponentRef,
  Fragment,
  createContext,
  useCallback,
  useContext,
  useId,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { CancelButton } from './controls'
import { Spinner } from './spinner'
import { CheckboxControl } from './checkbox'
import { CountBadge } from './badge'
import { useHoverGuard } from './hover-guard'
import { useHorizontalPanBridge } from './pan-bridge'
import { PaneFocusRing } from './pane-focus-ring'
import { visibleChoices } from './picker-items'
import { Tag } from './tag'

type Part<T extends HTMLElement> = { ref?: Ref<T>; children: ReactNode }

function usePartFocus<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null)
  const ref = useMemo(() => ({ current: node }), [node])
  function focus(focusVisible = true) {
    node?.focus({ preventScroll: true, focusVisible })
  }
  return { ref, node, attach: setNode, focus }
}

export function useListFocus() {
  return usePartFocus<HTMLElement>()
}

export function useGridFocus() {
  const part = usePartFocus<HTMLTableElement>()
  function capture(id: number) {
    part.node?.setPointerCapture(id)
  }
  return { ...part, capture }
}

export function useHandleFocus() {
  return usePartFocus<HTMLDivElement>()
}

export function useGridMetrics() {
  const [headerNode, setHeaderNode] = useState<HTMLTableSectionElement | null>(
    null,
  )
  const [sampleNode, setSampleNode] = useState<HTMLDivElement | null>(null)
  const header = useCallback((element: HTMLTableSectionElement | null) => {
    setHeaderNode(element)
  }, [])
  const sample = useCallback((element: HTMLDivElement | null) => {
    setSampleNode(element)
  }, [])
  return { header, headerNode, sample, sampleNode }
}
const hints = createContext<ReturnType<
  typeof BaseTooltip.createHandle<string>
> | null>(null)
export function GridHint({
  active,
  onOpen,
  label,
  children,
}: {
  active: boolean
  onOpen: ((assistive: boolean) => void) | undefined
  label: string
  children: ReactNode
}) {
  const handle = useContext(hints)
  const id = useId()
  useEffect(() => {
    if (!active || !handle) return
    handle.open(id)
    return () => {
      if (handle.isOpen) handle.close()
    }
  }, [active, handle, id])
  if (!handle) throw Error('GRID_HINT')
  function pressLink(event: PointerEvent<HTMLElement>) {
    if (!onOpen || event.button !== 0) return
    event.preventDefault()
    if (
      event.isTrusted &&
      (event.pointerType === 'mouse' || event.pointerType === 'pen')
    )
      event.currentTarget.setPointerCapture(event.pointerId)
  }
  function releaseLink(event: PointerEvent<HTMLElement>) {
    if (onOpen) event.preventDefault()
  }
  function activate(event: MouseEvent<HTMLElement>) {
    if (onOpen) onOpen(event.detail === 0)
    else if (event.detail === 0) handle?.open(id)
  }
  return (
    <BaseTooltip.Trigger
      handle={handle}
      id={id}
      payload={label}
      tabIndex={-1}
      type="button"
      closeOnClick={false}
      onPointerDown={pressLink}
      onPointerUp={releaseLink}
      onClick={activate}
      className="flex min-w-0 items-center gap-1"
    >
      {children}
    </BaseTooltip.Trigger>
  )
}
export function BulkSpace({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} className="py-4">
      <div className="h-control-xl" />
    </div>
  )
}

export function GridFrame({
  fill = false,
  bulkProbe,
  bulk,
  aboveBulk = false,
  pasteLabels,
  cancelPaste,
  rangeSelection,
  ref,
  boundaryRef,
  sampleRef,
  number,
  children,
  emptyText,
  announcement,
  announcementKey,
  embedded = false,
}: {
  bulkProbe?: Ref<HTMLDivElement> | undefined
  fill?: boolean | undefined
  bulk?: ReactNode
  aboveBulk?: boolean
  pasteLabels?: { resolving: string; cancel: string } | undefined
  cancelPaste: () => void
  rangeSelection: {
    subscribe: (listener: () => void) => () => void
    hasRange: () => boolean
  }
  children: ReactNode
  emptyText: string | undefined
  announcement?: string | undefined
  announcementKey?: number
  ref: Ref<HTMLDivElement>
  boundaryRef?: Ref<HTMLDivElement> | undefined
  sampleRef: Ref<HTMLDivElement>
  number: string | undefined
  embedded?: boolean
}) {
  const [handle] = useState(() => BaseTooltip.createHandle<string>())
  const hasRange = useSyncExternalStore(
    rangeSelection.subscribe,
    rangeSelection.hasRange,
  )
  const { scrolled, dismissHover, onPointerMove, cancelStaleHover } =
    useHoverGuard()
  const [hoverOpen, setHoverOpen] = useState(false)

  function onOpenChange(
    open: boolean,
    details: BaseTooltip.Root.ChangeEventDetails,
  ) {
    if (cancelStaleHover(open, details)) return
    setHoverOpen(open && details.reason === 'trigger-hover')
  }

  // Revealing a keyboard-active cell scrolls too. Keep its explicit hint open.
  useLayoutEffect(() => {
    if (scrolled && hoverOpen && handle.isOpen) handle.close()
  }, [scrolled, hoverOpen, handle])

  return (
    <div
      data-aster-scroll={embedded ? undefined : ''}
      onPointerMove={embedded ? undefined : onPointerMove}
      onScrollCapture={embedded ? undefined : dismissHover}
      className={
        embedded
          ? 'relative w-full min-w-0 overflow-x-clip overflow-y-visible'
          : fill
            ? 'relative h-full min-w-0 overflow-x-auto'
            : 'relative min-w-0 overflow-x-auto'
      }
    >
      <output className="sr-only">
        <Fragment key={announcementKey}>{announcement ?? ''}</Fragment>
      </output>
      <div className="sr-only" aria-hidden="true">
        {bulkProbe && <BulkSpace ref={bulkProbe} />}
        <div
          ref={sampleRef}
          className="flex h-(--row-h) min-w-max items-center px-1 text-body tabular-nums"
        >
          <span className="min-w-6">{number}</span>
        </div>
      </div>
      <hints.Provider value={handle}>
        <div
          ref={embedded ? undefined : ref}
          className={
            embedded
              ? 'w-full min-w-0 overflow-x-clip overflow-y-visible'
              : fill
                ? 'relative h-full min-w-(--spacer-width)'
                : 'relative min-w-(--spacer-width)'
          }
        >
          {boundaryRef && (
            <div
              aria-hidden="true"
              className="pointer-events-none sticky top-0 h-0"
            >
              <div
                ref={boundaryRef}
                className="absolute start-(--pinned-start) top-0 h-(--grid-height) w-(--spacer-width) translate-y-(--row-y)"
              />
            </div>
          )}
          {children}
        </div>
      </hints.Provider>
      {bulk !== undefined && (
        <div className="sticky bottom-0 left-0 z-sticky h-0 w-full">{bulk}</div>
      )}
      {pasteLabels && (
        <div className="sticky bottom-2 left-0 z-sticky flex h-0 w-full flex-col items-center justify-end">
          <output className="flex shrink-0 items-center gap-2 rounded-md border border-border bg-card px-3 py-1 text-body text-foreground shadow-floating">
            {pasteLabels.resolving}
            <CancelButton onCancel={cancelPaste}>
              {pasteLabels.cancel}
            </CancelButton>
          </output>
          {aboveBulk && (
            <div aria-hidden="true" className="my-3 h-control-xl shrink-0" />
          )}
        </div>
      )}
      <BaseTooltip.Root
        handle={handle}
        disabled={hasRange}
        onOpenChange={onOpenChange}
      >
        {({ payload }) =>
          !hasRange && typeof payload === 'string' ? (
            <TooltipPortal content={payload} />
          ) : null
        }
      </BaseTooltip.Root>
      {emptyText !== undefined && (
        <div className="absolute top-1/2 flex w-full justify-center text-body text-muted-foreground">
          {emptyText}
        </div>
      )}
    </div>
  )
}

const gridTable = cva(
  'peer w-full min-w-0 bg-card text-body text-card-foreground focus-visible:-outline-offset-2',
  {
    variants: {
      layout: {
        standalone: 'block h-120 overflow-auto rounded-md border border-border',
        fill: 'block h-full overflow-auto rounded-md border border-border',
        embedded: 'block overflow-x-clip overflow-y-visible',
      },
    },
  },
)

export function GridRoot({
  fill = false,
  ref,
  rootNode,
  tree,
  label,
  rowCount,
  columnCount,
  activeId,
  onKey,
  onFocus,
  editingInvalid = false,
  onInvalidGridPointerDown,
  onSurfacePointerDown,
  onRangeMove,
  onRangeEnd,
  embedded = false,
  panStrip,
  children,
}: Part<HTMLTableElement> & {
  rootNode?: HTMLTableElement | null
  fill?: boolean | undefined
  tree: boolean
  label: string
  rowCount: number
  columnCount: number
  activeId: string | undefined
  onKey: (event: KeyboardEvent<HTMLElement>) => void
  onFocus?: (() => void) | undefined
  editingInvalid?: boolean | undefined
  onInvalidGridPointerDown?: (() => void) | undefined
  onSurfacePointerDown: () => void
  onRangeMove: (event: PointerEvent<HTMLTableElement>) => void
  onRangeEnd: (event: PointerEvent<HTMLTableElement>) => void
  embedded?: boolean
  panStrip?: HTMLElement | null | undefined
}) {
  useHorizontalPanBridge(rootNode ?? null, panStrip ?? null, embedded)
  const layout = embedded ? 'embedded' : fill ? 'fill' : 'standalone'
  function focusGrid(event: PointerEvent<HTMLTableElement>) {
    if (event.button !== 0) return
    if (editingInvalid) {
      event.preventDefault()
      onInvalidGridPointerDown?.()
      return
    }
    if (event.target === event.currentTarget) {
      if (activeId === undefined) event.preventDefault()
      onSurfacePointerDown()
      return
    }
    event.preventDefault()
    if (activeId !== undefined) onSurfacePointerDown()
  }
  function handleFocus(event: FocusEvent<HTMLTableElement>) {
    if (event.target !== event.currentTarget) return
    onFocus?.()
  }
  // Rows and pinned cells paint over the focus outline, so draw it above them.
  const focusRing = embedded ? (
    <PaneFocusRing />
  ) : (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-sticky hidden rounded-md outline-2 -outline-offset-2 outline-ring peer-focus-visible:block"
    />
  )
  if (tree)
    return (
      <>
        <table
          ref={ref}
          role="treegrid"
          aria-label={label}
          aria-rowcount={rowCount}
          aria-colcount={columnCount}
          aria-multiselectable={true}
          data-grid-root=""
          aria-activedescendant={activeId}
          tabIndex={0}
          data-aster-scroll={embedded ? undefined : ''}
          onKeyDown={onKey}
          onFocus={handleFocus}
          onPointerDown={focusGrid}
          onPointerMove={onRangeMove}
          onPointerUp={onRangeEnd}
          onPointerCancel={onRangeEnd}
          onLostPointerCapture={onRangeEnd}
          className={gridTable({ layout })}
        >
          {children}
        </table>
        {focusRing}
      </>
    )
  return (
    <>
      <table
        ref={ref}
        role="grid"
        aria-label={label}
        aria-rowcount={rowCount}
        aria-colcount={columnCount}
        aria-multiselectable={true}
        data-grid-root=""
        aria-activedescendant={activeId}
        tabIndex={0}
        data-aster-scroll={embedded ? undefined : ''}
        onKeyDown={onKey}
        onFocus={handleFocus}
        onPointerDown={focusGrid}
        onPointerMove={onRangeMove}
        onPointerUp={onRangeEnd}
        onPointerCancel={onRangeEnd}
        onLostPointerCapture={onRangeEnd}
        className={gridTable({ layout })}
      >
        {children}
      </table>
      {focusRing}
    </>
  )
}

const gridHead = cva(
  'sticky top-0 z-sticky block bg-sunken text-caption font-medium text-muted-foreground',
  {
    variants: {
      embedded: {
        false: 'min-w-max',
        true: 'w-full overflow-x-clip',
      },
    },
  },
)

const gridHeadRow = cva('flex border-b border-border-subtle', {
  variants: {
    embedded: {
      false: 'w-(--spacer-width)',
      true: 'w-full overflow-x-clip',
    },
  },
})

export function GridHeader({
  ref,
  measureRef,
  embedded = false,
  twoTier = false,
  children,
}: Part<HTMLTableRowElement> & {
  measureRef: Ref<HTMLTableSectionElement>
  embedded?: boolean
  twoTier?: boolean
}) {
  return (
    <thead ref={measureRef} className={gridHead({ embedded })}>
      <tr
        ref={embedded ? undefined : ref}
        aria-rowindex={1}
        data-grid-header={embedded && twoTier ? undefined : ''}
        data-timeline-header={embedded && twoTier ? '' : undefined}
        className={gridHeadRow({ embedded })}
      >
        {children}
      </tr>
    </thead>
  )
}

const gridBody = cva('relative block h-(--grid-height)', {
  variants: {
    embedded: {
      false: 'w-(--spacer-width)',
      true: 'isolate w-full overflow-x-clip',
    },
  },
})

export function GridBody({
  ref,
  embedded = false,
  children,
}: Part<HTMLTableSectionElement> & { embedded?: boolean }) {
  return (
    <tbody ref={ref} className={gridBody({ embedded })}>
      {children}
    </tbody>
  )
}

const row = cva(
  'group absolute top-0 flex w-full translate-y-(--row-y) border-b border-border-subtle hover:bg-table-row-hover aria-selected:bg-table-row-selected',
  {
    variants: {
      opened: {
        true: 'bg-table-row-hover',
        false: 'bg-card',
      },
      group: {
        true: 'text-body font-medium',
        false: 'h-(--row-h)',
      },
      embedded: {
        true: 'overflow-x-clip',
        false: '',
      },
    },
    compoundVariants: [
      {
        group: true,
        embedded: false,
        class: 'h-11',
      },
    ],
  },
)

export function GridRow({
  ref,
  children,
  index,
  opened = false,
  selected,
  expanded,
  level,
  posInSet,
  setSize,
  busy,
  kind,
  embedded = false,
}: Part<HTMLTableRowElement> & {
  index: number
  opened?: boolean
  selected: boolean | undefined
  expanded: boolean | undefined
  posInSet: number | undefined
  setSize: number | undefined
  level: number | undefined
  busy: boolean
  kind: 'item' | 'group' | undefined
  embedded?: boolean
}) {
  const group = kind === 'group'
  return (
    <tr
      ref={ref}
      data-index={index}
      data-grid-row=""
      data-highlighted={opened && selected !== true ? '' : undefined}
      data-timeline-group={embedded && group ? '' : undefined}
      aria-rowindex={index + 2}
      aria-current={opened || undefined}
      aria-selected={selected}
      aria-expanded={expanded}
      aria-level={level}
      aria-posinset={posInSet}
      aria-setsize={setSize}
      aria-busy={busy}
      className={row({ group, embedded, opened })}
    >
      {children}
    </tr>
  )
}

const spacerCell = cva('w-(--spacer-width) shrink-0', {
  variants: {
    embedded: {
      true: 'translate-x-(--grid-x)',
      false: '',
    },
  },
})

export function GridSpacer({
  ref,
  embedded = false,
}: {
  ref?: Ref<ComponentRef<'td'>>
  embedded?: boolean
}) {
  return (
    <td ref={ref} aria-hidden="true" className={spacerCell({ embedded })} />
  )
}

const headerCell = cva(
  'group flex w-(--column-width) min-w-0 shrink-0 items-center gap-1 overflow-hidden border-r border-border-subtle bg-sunken font-medium tabular-nums',
  {
    variants: {
      position: {
        sticky: 'sticky start-(--pinned-start) z-sticky',
        fixed: 'relative z-sticky',
        flow: 'relative',
        panned: 'relative translate-x-(--grid-x)',
      },
      alignment: {
        leading: 'justify-center px-1',
        start: 'px-2 text-left',
        end: 'justify-end px-2 text-end',
      },
    },
  },
)

const bodyCell = cva(
  'flex min-w-0 shrink-0 items-center gap-1 overflow-hidden border-border-subtle tabular-nums',
  {
    variants: {
      surface: {
        pinnedSticky:
          'sticky start-(--pinned-start) z-sticky bg-card font-normal select-none group-hover:bg-table-row-hover group-aria-selected:bg-table-row-selected group-data-highlighted:bg-table-row-hover',
        pinnedFixed:
          'relative z-sticky bg-card font-normal select-none group-hover:bg-table-row-hover group-aria-selected:bg-table-row-selected group-data-highlighted:bg-table-row-hover',
        flow: 'relative font-normal select-none',
        panned: 'relative translate-x-(--grid-x) font-normal select-none',
        group: 'relative select-none',
        editingSticky:
          'sticky start-(--pinned-start) z-sticky bg-card font-normal',
        editingFixed: 'relative z-sticky bg-card font-normal',
        editingFlow: 'relative bg-card font-normal',
        editingPanned: 'relative translate-x-(--grid-x) bg-card font-normal',
      },
      layout: {
        leading:
          'w-(--column-width) cursor-default justify-center border-r px-1',
        start: 'w-(--column-width) cursor-default border-r px-2 text-left',
        end: 'w-(--column-width) cursor-default justify-end border-r px-2 text-end',
        startPicker:
          'w-(--column-width) cursor-pointer border-r px-2 text-left',
        endPicker:
          'w-(--column-width) cursor-pointer justify-end border-r px-2 text-end',
        startText: 'w-(--column-width) cursor-text border-r px-2 text-left',
        endText:
          'w-(--column-width) cursor-text justify-end border-r px-2 text-end',
        full: 'w-full cursor-default px-2 text-left',
      },
      outline: {
        none: '',
        editing: 'outline-2 -outline-offset-2 outline-ring',
        invalid: 'outline-2 -outline-offset-2 outline-invalid',
      },
    },
  },
)

function resolveBodySurface(
  pinned: boolean,
  embedded: boolean,
  full: boolean,
  editing: boolean,
) {
  if (full) return 'group' as const
  if (editing) {
    if (pinned)
      return embedded ? ('editingFixed' as const) : ('editingSticky' as const)
    return embedded ? ('editingPanned' as const) : ('editingFlow' as const)
  }
  if (pinned)
    return embedded ? ('pinnedFixed' as const) : ('pinnedSticky' as const)
  return embedded ? ('panned' as const) : ('flow' as const)
}

function resolveBodyLayout(
  leading: boolean,
  full: boolean,
  align: 'start' | 'end',
  editableText: boolean,
  picker: boolean,
) {
  if (full) return 'full' as const
  if (leading) return 'leading' as const
  if (picker)
    return align === 'end' ? ('endPicker' as const) : ('startPicker' as const)
  if (editableText)
    return align === 'end' ? ('endText' as const) : ('startText' as const)
  return align === 'end' ? ('end' as const) : ('start' as const)
}

export function GridCell({
  ref,
  children,
  id,
  headerLabel,
  rowHeader = false,
  colIndex,
  span,
  sort,
  pinned,
  embedded = false,
  active,
  editing = false,
  readOnly = false,
  busy = false,
  invalid = false,
  picker = false,
  editableText = false,
  align = 'start',
  onActivate,
  range,
  filling,
  onFill,
  onRelease,
}: Part<ComponentRef<'td'>> & {
  id: string
  headerLabel?: string | undefined
  rowHeader?: boolean | undefined
  colIndex: number
  span?: number
  sort?: 'ascending' | 'descending' | undefined
  pinned: boolean
  embedded?: boolean
  active: boolean
  editing?: boolean | undefined
  readOnly?: boolean | undefined
  busy?: boolean | undefined
  invalid?: boolean | undefined
  picker?: boolean
  editableText?: boolean | undefined
  align?: 'start' | 'end' | undefined
  filling?: boolean | undefined
  onFill?: ((event: PointerEvent) => void) | undefined
  range?:
    { top: boolean; bottom: boolean; left: boolean; right: boolean } | undefined
  onActivate: (event: PointerEvent<ComponentRef<'td'>>) => boolean
  onRelease?: (() => void) | undefined
}) {
  function activate(event: PointerEvent<ComponentRef<'td'>>) {
    if (
      event.button === 0 &&
      onActivate(event) &&
      event.isTrusted &&
      !event.defaultPrevented
    )
      event.currentTarget.setPointerCapture(event.pointerId)
  }
  function release(event: PointerEvent<ComponentRef<'td'>>) {
    if (event.button === 0 && !event.defaultPrevented) onRelease?.()
  }
  const full = span !== undefined
  const leading = colIndex === 1 && !full
  const header = headerLabel !== undefined
  if (header) {
    const alignment = leading ? 'leading' : align
    const position = pinned
      ? embedded
        ? 'fixed'
        : 'sticky'
      : embedded
        ? 'panned'
        : 'flow'
    return (
      <th
        ref={ref}
        id={id}
        aria-label={headerLabel}
        aria-colindex={colIndex}
        aria-sort={sort}
        data-active={active ? '' : undefined}
        className={headerCell({ position, alignment })}
        onPointerDown={activate}
      >
        {children}
      </th>
    )
  }
  const surface = resolveBodySurface(pinned, embedded, full, editing)
  const layout = resolveBodyLayout(
    leading,
    full,
    align,
    editableText && !editing && !busy,
    picker && !editing && !busy,
  )
  const outline = invalid ? 'invalid' : editing ? 'editing' : 'none'
  function startFill(event: PointerEvent) {
    if (
      event.button !== 0 ||
      (event.pointerType !== 'mouse' && event.pointerType !== 'pen')
    )
      return
    event.preventDefault()
    event.stopPropagation()
    onFill?.(event)
  }
  const handle = onFill && (
    <span
      aria-hidden="true"
      data-grid-fill=""
      className="absolute right-0 bottom-0 z-sticky size-3.5 cursor-crosshair"
      onPointerDown={startFill}
    >
      <span className="absolute right-0 bottom-0 size-2 bg-ring" />
    </span>
  )
  const cellClass = bodyCell({ surface, layout, outline })
  if (rowHeader)
    return (
      <th
        ref={ref}
        id={id}
        aria-colindex={colIndex}
        aria-readonly={readOnly ? true : undefined}
        aria-busy={busy ? true : undefined}
        aria-invalid={invalid ? true : undefined}
        data-active={active ? '' : undefined}
        aria-selected={range ? true : undefined}
        data-grid-filling={filling === true ? '' : undefined}
        data-grid-range={range ? '' : undefined}
        data-range-top={range?.top === true ? '' : undefined}
        data-range-bottom={range?.bottom === true ? '' : undefined}
        data-range-left={range?.left === true ? '' : undefined}
        data-range-right={range?.right === true ? '' : undefined}
        data-editing={editing ? '' : undefined}
        className={cellClass}
        onPointerDown={activate}
        onPointerUp={release}
      >
        {children}
        {handle}
      </th>
    )
  return (
    <td
      ref={ref}
      id={id}
      aria-colindex={colIndex}
      aria-colspan={span}
      aria-readonly={readOnly ? true : undefined}
      aria-busy={busy ? true : undefined}
      aria-invalid={invalid ? true : undefined}
      data-active={active ? '' : undefined}
      aria-selected={range ? true : undefined}
      data-grid-filling={filling === true ? '' : undefined}
      data-grid-range={range ? '' : undefined}
      data-range-top={range?.top === true ? '' : undefined}
      data-range-bottom={range?.bottom === true ? '' : undefined}
      data-range-left={range?.left === true ? '' : undefined}
      data-range-right={range?.right === true ? '' : undefined}
      data-editing={editing ? '' : undefined}
      className={cellClass}
      onPointerDown={activate}
      onPointerUp={release}
    >
      {children}
      {handle}
    </td>
  )
}

export function GridCellTrailing({ children }: { children: ReactNode }) {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1">{children}</span>
  )
}

export function GridPendingMarker({ label }: { label: string }) {
  return (
    <>
      <span
        aria-hidden="true"
        data-grid-pending=""
        className="size-1.5 shrink-0 rounded-full bg-info-text"
      />
      <span className="sr-only">{label}</span>
    </>
  )
}

export function GridErrorMarker() {
  return (
    <span
      aria-hidden="true"
      data-grid-error=""
      className="inline-flex shrink-0 items-center text-destructive-text"
    >
      <CircleAlert size="xs" />
    </span>
  )
}

export function GridEditAffordance({
  date,
  picker,
  active,
  onEdit,
}: {
  active: boolean
  date: boolean
  picker: boolean
  onEdit: () => void
}) {
  const [pressed, setPressed] = useState(false)
  function handleDown(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0) return
    setPressed(true)
    event.preventDefault()
    event.stopPropagation()
  }
  function handleUp(event: PointerEvent<HTMLSpanElement>) {
    if (event.button !== 0) return
    event.stopPropagation()
    if (!pressed) return
    setPressed(false)
    onEdit()
  }
  function handleCancel() {
    setPressed(false)
  }
  return (
    <span
      aria-hidden="true"
      data-grid-edit-affordance=""
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleCancel}
      className={cn(
        'inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-faint-foreground hover:bg-accent',
        active ? 'opacity-100' : 'group-hover:opacity-100 can-hover:opacity-0',
      )}
    >
      {date ? (
        <Calendar size="xs" />
      ) : picker ? (
        <ChevronDown size="xs" />
      ) : (
        <Pencil size="xs" />
      )}
    </span>
  )
}

export function GridCheckbox({
  label,
  checked,
  disabled = false,
  busy = false,
  leading = false,
  onToggle,
}: {
  label: string
  checked: boolean | 'indeterminate'
  disabled?: boolean
  busy?: boolean
  leading?: boolean
  onToggle: (shift: boolean) => void
}) {
  function options() {
    return {
      label,
      checked,
      disabled,
      inGrid: true,
      labelHidden: true as const,
    }
  }
  return (
    <span
      data-grid-checkbox={busy ? 'busy' : 'ready'}
      className="relative inline-flex size-6 shrink-0 items-center justify-center"
    >
      <span className={busy ? 'inline-flex opacity-0' : 'inline-flex'}>
        <CheckboxControl
          options={options()}
          onGridToggle={onToggle}
          leading={leading}
        />
      </span>
      {busy && (
        <span
          className={
            leading
              ? 'pointer-events-none absolute left-0 inline-flex'
              : 'pointer-events-none absolute inline-flex'
          }
        >
          <Spinner label={label} />
        </span>
      )}
    </span>
  )
}

export function GridToggle({
  depth = 0,
  expanded,
  label,
  onToggle,
  onGuardPointerDown,
}: {
  expanded: boolean
  label: string
  onToggle: () => void
  onGuardPointerDown?: (() => boolean) | undefined
  depth?: number | undefined
}) {
  function handlePointerDown(event: PointerEvent<HTMLElement>) {
    event.stopPropagation()
    if (event.button === 0 && onGuardPointerDown?.() === true)
      event.preventDefault()
  }
  return (
    <>
      {indent(depth)}
      <BaseButton
        type="button"
        tabIndex={-1}
        aria-label={label}
        aria-expanded={expanded}
        onPointerDown={handlePointerDown}
        onClick={onToggle}
        className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent"
      >
        <span
          aria-hidden="true"
          data-grid-chevron=""
          className={cn(
            'inline-flex shrink-0 motion-safe:transition-transform motion-safe:duration-base motion-safe:ease-enter',
            expanded && 'rotate-90',
          )}
        >
          <ChevronRight size="sm" />
        </span>
      </BaseButton>
    </>
  )
}

function indent(depth: number) {
  return Array.from({ length: depth }, (_, level) => (
    <Fragment key={level}>
      <span aria-hidden="true" className="shrink-0 ps-5" />
    </Fragment>
  ))
}

export function GridIndent({
  depth,
  leaf,
  children,
}: {
  depth: number
  leaf: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 items-center">
      {indent(depth)}
      {leaf && <span aria-hidden="true" className="size-6 shrink-0" />}
      {children}
    </div>
  )
}

const value = cva('min-w-0 truncate', {
  variants: {
    tone: {
      text: '',
      muted: 'text-muted-foreground',
      date: 'tabular-nums',
      destructive: 'text-destructive-text',
      warning: 'text-warning-text',
      link: 'cursor-pointer rounded-sm text-link',
    },
  },
})

export function GridValue({
  children,
  tone: contentTone = 'text',
  muted = false,
}: {
  children: ReactNode
  tone?: 'text' | 'muted' | 'date' | 'destructive' | 'warning' | 'link'
  muted?: boolean
}) {
  const tone = muted ? 'muted' : contentTone
  return <span className={value({ tone })}>{children}</span>
}

export function GridHeaderLabel({
  children,
  sort,
  onSort,
  disabled,
  align,
}: {
  children: string
  sort: 'ascending' | 'descending' | undefined
  onSort?: (() => void) | undefined
  disabled?: boolean
  align?: 'start' | 'end' | undefined
}) {
  const label = (
    <>
      <span className="min-w-0 truncate">{children}</span>
      {sort !== undefined && (
        <span
          aria-hidden="true"
          data-grid-sort=""
          className={cn(
            'inline-flex shrink-0 motion-safe:transition-transform motion-safe:duration-fast motion-safe:ease-enter',
            sort === 'descending' && 'rotate-180',
          )}
        >
          <ArrowUp size="xs" />
        </span>
      )}
    </>
  )
  if (!onSort) return label
  return (
    <BaseButton
      tabIndex={-1}
      disabled={disabled}
      onClick={onSort}
      className={cn(
        'flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1 hover:text-foreground',
        align === 'end' && 'justify-end',
      )}
    >
      {label}
    </BaseButton>
  )
}

export function GridCount({
  count,
  format,
  label,
}: {
  count: number
  format: (n: number, capped: boolean) => string
  label: string
}) {
  return (
    <>
      <CountBadge count={count} format={format} />
      <span className="sr-only">{label}</span>
    </>
  )
}

export function GridOptions({
  options,
  width,
  overflowText,
  overflowLabel,
}: {
  options: readonly {
    label: string
    hue: OptionHue
    variant?: 'subtle' | 'solid' | undefined
  }[]
  width: number | undefined
  overflowText: (hidden: number) => string
  overflowLabel: (hidden: number) => string
}) {
  // Each tag gets up to 80 px. Allow for cell padding, the divider and gaps,
  // reserving 40 px for the localized count only when the tags would overflow.
  const visible =
    width === undefined
      ? options.length
      : visibleChoices(
          options.length,
          width - 17,
          (index) => (index === options.length - 1 ? 80 : 84),
          () => 40,
        )
  const hidden = options.length - visible
  return (
    <div
      className={
        width === undefined
          ? 'flex min-w-0 flex-wrap items-center gap-1'
          : 'flex min-w-0 items-center gap-1'
      }
    >
      {options.slice(0, visible).map(({ hue, label, variant }, index) => (
        <Fragment key={index}>
          <span className="inline-flex max-w-20 min-w-0">
            <Tag hue={hue} variant={variant}>
              {label}
            </Tag>
          </span>
        </Fragment>
      ))}
      {hidden > 0 && (
        <>
          <span
            aria-hidden="true"
            className="truncate text-caption text-muted-foreground"
          >
            {overflowText(hidden)}
          </span>
          <span className="sr-only">{overflowLabel(hidden)}</span>
        </>
      )}
    </div>
  )
}
