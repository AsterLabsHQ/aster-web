import { cva } from 'class-variance-authority'
import type { ComponentRef, PointerEvent, ReactNode } from 'react'
import type { Part } from './grid-table'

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
  grip,
  line,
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
  grip?: ReactNode
  line?: 'before' | 'after' | undefined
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
  const marker = line !== undefined && (
    <span
      aria-hidden="true"
      className={
        line === 'before'
          ? 'pointer-events-none absolute inset-x-0 top-0 h-0.5 bg-ring'
          : 'pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-ring'
      }
    />
  )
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
        {marker}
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
      {grip}
      {grip === undefined ? (
        children
      ) : (
        <span className="relative inline-flex min-w-6 flex-1 items-center justify-center">
          {children}
        </span>
      )}
      {handle}
      {marker}
    </td>
  )
}

export function GridCellTrailing({ children }: { children: ReactNode }) {
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1">{children}</span>
  )
}
