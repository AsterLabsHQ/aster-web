import { cva } from 'class-variance-authority'
import type {
  ComponentRef,
  FocusEvent,
  KeyboardEvent,
  PointerEvent,
  ReactNode,
  Ref,
} from 'react'
import { useHorizontalPanBridge } from './pan-bridge'
import { PaneFocusRing } from './pane-focus-ring'

export type Part<T extends HTMLElement> = { ref?: Ref<T>; children: ReactNode }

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
