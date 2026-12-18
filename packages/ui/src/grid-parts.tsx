import type { OptionHue } from '@aster/tokens'
import { ArrowUp, SquareCheck, ChevronRight } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { TooltipPortal } from './tooltip'
import { cva } from 'class-variance-authority'
import { cn } from './cn'
import {
  Fragment,
  createContext,
  useCallback,
  useContext,
  useId,
  useEffect,
  useMemo,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { Checkbox } from './checkbox'
import { CountBadge } from './badge'
import { useHorizontalPanBridge } from './pan-bridge'
import { Tag } from './tag'

type Part<T extends HTMLElement> = { ref?: Ref<T>; children: ReactNode }

function usePartFocus<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null)
  const ref = useMemo(() => ({ current: node }), [node])
  function focus() {
    node?.focus({ preventScroll: true })
  }
  return { ref, node, attach: setNode, focus }
}

export function useGridFocus() {
  return usePartFocus<HTMLTableElement>()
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
  onOpen: (() => void) | undefined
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
  function activate(event: MouseEvent<HTMLElement>) {
    if (event.detail !== 0) return
    if (onOpen) onOpen()
    else handle?.open(id)
  }
  return (
    <BaseTooltip.Trigger
      handle={handle}
      id={id}
      payload={label}
      tabIndex={-1}
      type="button"
      closeOnClick={false}
      onClick={activate}
      className="flex min-w-0 items-center gap-1"
    >
      {children}
    </BaseTooltip.Trigger>
  )
}
export function GridFrame({
  ref,
  sampleRef,
  number,
  children,
  emptyText,
  embedded = false,
}: {
  children: ReactNode
  emptyText: string | undefined
  ref: Ref<HTMLDivElement>
  sampleRef: Ref<HTMLDivElement>
  number: string | undefined
  embedded?: boolean
}) {
  const [handle] = useState(() => BaseTooltip.createHandle<string>())
  return (
    <div
      data-aster-scroll={embedded ? undefined : ''}
      className={
        embedded
          ? 'relative w-full min-w-0 overflow-x-clip overflow-y-visible'
          : 'relative min-w-0 overflow-x-auto'
      }
    >
      <div className="sr-only" aria-hidden="true">
        <div
          ref={sampleRef}
          className="flex h-(--row-h) min-w-max items-center gap-1 px-1 text-body tabular-nums"
        >
          <span className="size-6" />
          {number}
        </div>
      </div>
      <hints.Provider value={handle}>
        <div
          ref={embedded ? undefined : ref}
          className={
            embedded
              ? 'w-full min-w-0 overflow-x-clip overflow-y-visible'
              : 'min-w-(--spacer-width)'
          }
        >
          {children}
        </div>
      </hints.Provider>
      <BaseTooltip.Root handle={handle}>
        {({ payload }) =>
          typeof payload === 'string' ? (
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
  'w-full min-w-0 bg-card text-body text-card-foreground focus-visible:-outline-offset-2',
  {
    variants: {
      embedded: {
        false: 'block h-120 overflow-auto rounded-md border border-border',
        true: 'block overflow-x-clip overflow-y-visible',
      },
    },
  },
)

export function GridRoot({
  ref,
  rootNode,
  tree,
  label,
  rowCount,
  columnCount,
  activeId,
  onKey,
  onFocus,
  embedded = false,
  panStrip,
  children,
}: Part<HTMLTableElement> & {
  rootNode?: HTMLTableElement | null
  tree: boolean
  label: string
  rowCount: number
  columnCount: number
  activeId: string | undefined
  onKey: (event: KeyboardEvent<HTMLElement>) => void
  onFocus?: (() => void) | undefined
  embedded?: boolean
  panStrip?: HTMLElement | null | undefined
}) {
  useHorizontalPanBridge(rootNode ?? null, panStrip ?? null, embedded)
  function focusGrid(event: PointerEvent<HTMLTableElement>) {
    if (event.button !== 0 || event.target === event.currentTarget) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
  }
  function handleFocus(event: FocusEvent<HTMLTableElement>) {
    if (event.target !== event.currentTarget) return
    onFocus?.()
  }
  if (tree)
    return (
      <table
        ref={ref}
        role="treegrid"
        aria-label={label}
        aria-rowcount={rowCount}
        aria-colcount={columnCount}
        aria-multiselectable={true}
        aria-activedescendant={activeId}
        tabIndex={0}
        data-aster-scroll={embedded ? undefined : ''}
        onKeyDown={onKey}
        onFocus={handleFocus}
        onPointerDown={focusGrid}
        className={gridTable({ embedded })}
      >
        {children}
      </table>
    )
  return (
    <table
      ref={ref}
      role="grid"
      aria-label={label}
      aria-rowcount={rowCount}
      aria-colcount={columnCount}
      aria-multiselectable={true}
      aria-activedescendant={activeId}
      tabIndex={0}
      data-aster-scroll={embedded ? undefined : ''}
      onKeyDown={onKey}
      onFocus={handleFocus}
      onPointerDown={focusGrid}
      className={gridTable({ embedded })}
    >
      {children}
    </table>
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
  'group absolute top-0 flex w-full translate-y-(--row-y) border-b border-border-subtle bg-card hover:bg-table-row-hover aria-selected:bg-table-row-selected',
  {
    variants: {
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
      data-timeline-group={embedded && group ? '' : undefined}
      aria-rowindex={index + 2}
      aria-selected={selected}
      aria-expanded={expanded}
      aria-level={level}
      aria-posinset={posInSet}
      aria-setsize={setSize}
      aria-busy={busy}
      className={row({ group, embedded })}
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
  ref?: Ref<HTMLTableCellElement>
  embedded?: boolean
}) {
  return (
    <td ref={ref} aria-hidden="true" className={spacerCell({ embedded })} />
  )
}

const cell = cva(
  'flex min-w-0 shrink-0 items-center gap-1 overflow-hidden border-border-subtle tabular-nums data-active:outline-2 data-active:-outline-offset-2 data-active:outline-primary',
  {
    variants: {
      leading: { true: 'px-1', false: 'px-2' },
      full: {
        true: 'w-full',
        false: 'w-(--column-width) border-r',
      },
      position: {
        sticky: 'sticky start-(--pinned-start) z-sticky',
        fixed: 'relative z-sticky',
        flow: 'relative',
        panned: 'relative translate-x-(--grid-x)',
      },
      header: { true: 'group bg-sunken font-medium', false: '' },
      align: { start: 'text-left', end: 'justify-end text-end' },
    },
    compoundVariants: [
      { header: false, full: false, className: 'font-normal' },
      {
        position: 'sticky',
        header: false,
        className:
          'bg-card group-hover:bg-table-row-hover group-aria-selected:bg-table-row-selected',
      },
      {
        position: 'fixed',
        header: false,
        className:
          'bg-card group-hover:bg-table-row-hover group-aria-selected:bg-table-row-selected',
      },
    ],
  },
)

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
  align = 'start',
  onActivate,
}: Part<HTMLTableCellElement> & {
  id: string
  headerLabel?: string | undefined
  rowHeader?: boolean | undefined
  colIndex: number
  span?: number
  sort?: 'ascending' | 'descending' | undefined
  pinned: boolean
  embedded?: boolean
  active: boolean
  align?: 'start' | 'end' | undefined
  onActivate: () => void
}) {
  function activate(event: PointerEvent<HTMLTableCellElement>) {
    if (event.button === 0) onActivate()
  }
  const full = span !== undefined
  const leading = colIndex === 1 && !full
  const header = headerLabel !== undefined
  const position = pinned
    ? embedded
      ? 'fixed'
      : 'sticky'
    : embedded && !full
      ? 'panned'
      : 'flow'
  if (header || rowHeader)
    return (
      <th
        ref={ref}
        id={id}
        aria-label={headerLabel}
        aria-colindex={colIndex}
        aria-sort={sort}
        data-active={active ? '' : undefined}
        className={cell({
          leading,
          full: false,
          position,
          header,
          align,
        })}
        onPointerDown={activate}
      >
        {children}
      </th>
    )
  return (
    <td
      ref={ref}
      id={id}
      aria-colindex={colIndex}
      aria-colspan={span}
      data-active={active ? '' : undefined}
      className={cell({
        leading,
        full,
        position,
        header: false,
        align,
      })}
      onPointerDown={activate}
    >
      {children}
    </td>
  )
}

export function GridSelection({
  label,
  checked,
  onToggle,
}: { label: string } & (
  | { checked?: never; onToggle?: never }
  | { checked: boolean; onToggle: () => void }
)) {
  if (checked === undefined) return <SquareCheck size="md" aria-label={label} />
  return (
    <Checkbox
      inGrid
      labelHidden
      label={label}
      checked={checked}
      onCheckedChange={onToggle}
    />
  )
}

function isolateToggle(event: PointerEvent<HTMLElement>) {
  event.stopPropagation()
}

export function GridToggle({
  expanded,
  label,
  onToggle,
}: {
  expanded: boolean
  label: string
  onToggle: () => void
}) {
  return (
    <BaseButton
      type="button"
      tabIndex={-1}
      aria-label={label}
      aria-expanded={expanded}
      onPointerDown={isolateToggle}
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
}: {
  children: string
  sort: 'ascending' | 'descending' | undefined
}) {
  return (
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
  options: readonly { label: string; hue: OptionHue }[]
  width: number
  overflowText: (hidden: number) => string
  overflowLabel: (hidden: number) => string
}) {
  // Each tag gets up to 80 px. Allow for cell padding, the divider and gaps,
  // reserving 40 px for the localized count only when the tags would overflow.
  const available = width - 17
  const visible =
    options.length * 84 - 4 <= available
      ? options.length
      : Math.max(0, Math.floor((available - 40) / 84))
  const hidden = options.length - visible
  return (
    <div className="flex min-w-0 items-center gap-1">
      {options.slice(0, visible).map(({ hue, label }, index) => (
        <Fragment key={index}>
          <span className="inline-flex max-w-20 min-w-0">
            <Tag hue={hue}>{label}</Tag>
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
