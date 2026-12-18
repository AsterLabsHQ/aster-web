import type { OptionHue } from '@aster/tokens'
import {
  ArrowUp,
  SquareCheck,
  ChevronDown,
  ChevronRight,
} from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { TooltipPortal } from './tooltip'
import { cva } from 'class-variance-authority'
import {
  Fragment,
  createContext,
  useContext,
  useId,
  useEffect,
  useState,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { Checkbox } from './checkbox'
import { CountBadge } from './badge'
import { Tag } from './tag'

type Part<T extends HTMLElement> = { ref?: Ref<T>; children: ReactNode }

function usePartFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  function focus() {
    ref.current?.focus({ preventScroll: true })
  }
  return { ref, focus }
}

export function useGridFocus() {
  return usePartFocus<HTMLTableElement>()
}

export function useHandleFocus() {
  return usePartFocus<HTMLDivElement>()
}

export function useGridMetrics() {
  const header = useRef<HTMLTableSectionElement>(null)
  const sample = useRef<HTMLDivElement>(null)
  return { header, sample }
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
}: {
  children: ReactNode
  emptyText: string | undefined
  ref: Ref<HTMLDivElement>
  sampleRef: Ref<HTMLDivElement>
  number: string | undefined
}) {
  const [handle] = useState(() => BaseTooltip.createHandle<string>())
  return (
    <div className="relative min-w-0 overflow-x-auto">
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
        <div ref={ref} className="min-w-(--spacer-width)">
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

export function GridRoot({
  ref,
  tree,
  label,
  rowCount,
  columnCount,
  activeId,
  onKey,
  children,
}: Part<HTMLTableElement> & {
  tree: boolean
  label: string
  rowCount: number
  columnCount: number
  activeId: string | undefined
  onKey: (event: KeyboardEvent<HTMLElement>) => void
}) {
  function focusGrid(event: PointerEvent<HTMLTableElement>) {
    if (event.button !== 0 || event.target === event.currentTarget) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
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
        onKeyDown={onKey}
        onPointerDown={focusGrid}
        className="block h-120 w-full min-w-0 overflow-auto rounded-md border border-border bg-card text-body text-card-foreground focus-visible:-outline-offset-2"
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
      onKeyDown={onKey}
      onPointerDown={focusGrid}
      className="block h-120 w-full min-w-0 overflow-auto rounded-md border border-border bg-card text-body text-card-foreground focus-visible:-outline-offset-2"
    >
      {children}
    </table>
  )
}

export function GridHeader({
  ref,
  measureRef,
  children,
}: Part<HTMLTableRowElement> & { measureRef: Ref<HTMLTableSectionElement> }) {
  return (
    <thead
      ref={measureRef}
      className="sticky top-0 z-sticky block min-w-max bg-sunken text-caption font-medium text-muted-foreground"
    >
      <tr
        ref={ref}
        aria-rowindex={1}
        data-grid-header=""
        className="flex w-(--spacer-width) border-b border-border-subtle"
      >
        {children}
      </tr>
    </thead>
  )
}

export function GridBody({ ref, children }: Part<HTMLTableSectionElement>) {
  return (
    <tbody
      ref={ref}
      className="relative block h-(--grid-height) w-(--spacer-width)"
    >
      {children}
    </tbody>
  )
}

const row = cva(
  'group absolute top-0 flex w-full translate-y-(--row-y) border-b border-border-subtle bg-card hover:bg-table-row-hover aria-selected:bg-table-row-selected',
  {
    variants: {
      group: {
        true: 'h-11 text-body font-medium',
        false: 'h-(--row-h)',
      },
    },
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
}: Part<HTMLTableRowElement> & {
  index: number
  selected: boolean | undefined
  expanded: boolean | undefined
  posInSet: number | undefined
  setSize: number | undefined
  level: number | undefined
  busy: boolean
  kind: 'item' | 'group' | undefined
}) {
  const group = kind === 'group'
  return (
    <tr
      ref={ref}
      data-index={index}
      aria-rowindex={index + 2}
      aria-selected={selected}
      aria-expanded={expanded}
      aria-level={level}
      aria-posinset={posInSet}
      aria-setsize={setSize}
      aria-busy={busy}
      className={row({ group })}
    >
      {children}
    </tr>
  )
}

export function GridSpacer({ ref }: { ref?: Ref<HTMLTableCellElement> }) {
  return (
    <td ref={ref} aria-hidden="true" className="w-(--spacer-width) shrink-0" />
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
      pinned: {
        true: 'sticky start-(--pinned-start) z-sticky',
        false: 'relative',
      },
      header: { true: 'bg-sunken font-medium', false: '' },
      align: { start: 'text-left', end: 'justify-end text-end' },
    },
    compoundVariants: [
      { header: false, full: false, className: 'font-normal' },
      {
        pinned: true,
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
          pinned,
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
        pinned,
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
      {expanded ? <ChevronDown size="sm" /> : <ChevronRight size="sm" />}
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
      {sort === 'ascending' && <ArrowUp size="xs" />}
      {sort === 'descending' && <ChevronDown size="xs" />}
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
