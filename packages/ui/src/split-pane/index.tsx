import { Separator as BaseSeparator } from '@base-ui/react/separator'
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { Menu, MenuItem } from '../menu'
import { setPaneWidth } from './geometry'

export type SplitPaneMode = 'leading' | 'split' | 'trailing'

type Drag = { pointer: number; x: number; width: number; collapsed: boolean }

export type SplitPaneMenuProps = {
  width: number
  min: number
  max: number
  defaultWidth?: number | undefined
  collapsed: boolean
  onWidthChange: (width: number) => void
  onCollapsedChange: (collapsed: boolean) => void
  menuLabel: string
  narrowLabel: string
  widenLabel: string
  resetLabel?: string | undefined
  collapseLabel: string
  restoreLabel: string
  open: boolean
  onOpenChange: (open: boolean) => void
  returnFocusRef?: RefObject<HTMLElement | null> | undefined
}

function splitMenuTrigger(label: string) {
  return {
    label,
    variant: 'ghost' as const,
    size: 'sm' as const,
    icon: 'Ellipsis' as const,
    iconOnly: true,
  }
}

function splitMenuAlign() {
  return 'end' as const
}

export function SplitPaneMenu({
  width,
  min,
  max,
  defaultWidth,
  collapsed,
  onWidthChange,
  onCollapsedChange,
  menuLabel,
  narrowLabel,
  widenLabel,
  resetLabel,
  collapseLabel,
  restoreLabel,
  open,
  onOpenChange,
  returnFocusRef,
}: SplitPaneMenuProps) {
  function bound(value: number) {
    return Math.min(max, Math.max(min, value))
  }
  function narrow() {
    if (collapsed) return
    const next = bound(width - 32)
    if (next !== width) onWidthChange(next)
  }
  function widen() {
    if (collapsed) {
      onCollapsedChange(false)
      return
    }
    const next = bound(width + 32)
    if (next !== width) onWidthChange(next)
  }
  function reset() {
    if (collapsed) onCollapsedChange(false)
    if (defaultWidth === undefined) return
    const next = bound(defaultWidth)
    if (next !== width) onWidthChange(next)
  }
  function toggleCollapsed() {
    onCollapsedChange(!collapsed)
  }
  const items = (
    <>
      <MenuItem disabled={collapsed || width <= min} onSelect={narrow}>
        {narrowLabel}
      </MenuItem>
      <MenuItem disabled={!collapsed && width >= max} onSelect={widen}>
        {widenLabel}
      </MenuItem>
      {resetLabel !== undefined && defaultWidth !== undefined && (
        <MenuItem
          disabled={!collapsed && width === bound(defaultWidth)}
          onSelect={reset}
        >
          {resetLabel}
        </MenuItem>
      )}
      <MenuItem onSelect={toggleCollapsed}>
        {collapsed ? restoreLabel : collapseLabel}
      </MenuItem>
    </>
  )
  if (returnFocusRef !== undefined)
    return (
      <Menu
        open={open}
        onOpenChange={onOpenChange}
        gridRef={returnFocusRef}
        label={menuLabel}
        align={splitMenuAlign()}
        trigger={splitMenuTrigger(menuLabel)}
      >
        {items}
      </Menu>
    )
  return (
    <Menu
      open={open}
      onOpenChange={onOpenChange}
      label={menuLabel}
      align={splitMenuAlign()}
      trigger={splitMenuTrigger(menuLabel)}
    >
      {items}
    </Menu>
  )
}

export type SplitPaneProps = {
  mode: SplitPaneMode
  width: number
  min: number
  max: number
  collapsed?: boolean | undefined
  onWidthChange: (width: number) => void
  onCollapsedChange?: ((collapsed: boolean) => void) | undefined
  resizeLabel: string
  separatorRef?: RefObject<HTMLDivElement | null>
  bulkBar?: ReactNode
  leading: ReactNode
  trailing: ReactNode
}

export function SplitPane({
  mode,
  width,
  min,
  max,
  collapsed: controlledCollapsed,
  onWidthChange,
  onCollapsedChange,
  resizeLabel,
  separatorRef: externalSeparatorRef,
  leading,
  bulkBar,
  trailing,
}: SplitPaneProps) {
  const primaryId = useId()
  const internalSeparatorRef = useRef<HTMLDivElement>(null)
  const separatorRef = externalSeparatorRef ?? internalSeparatorRef
  const [internalCollapsed, setInternalCollapsed] = useState(false)
  const collapsed = controlledCollapsed ?? internalCollapsed
  const [drag, setDrag] = useState<Drag | null>(null)
  const [preview, setPreview] = useState<number>()

  function bound(value: number) {
    return Math.min(max, Math.max(min, value))
  }

  const effective = bound(width)
  const current = preview ?? (collapsed ? 0 : effective)
  const visibleLeading = !collapsed || (preview !== undefined && preview > 0)

  function setCollapsedState(next: boolean) {
    if (controlledCollapsed === undefined) setInternalCollapsed(next)
    onCollapsedChange?.(next)
  }

  function applyPaneWidth(element: HTMLDivElement | null) {
    if (element) setPaneWidth(element, current)
  }

  function cancel(pointer: number) {
    if (drag?.pointer !== pointer) return
    setDrag(null)
    setPreview(undefined)
  }

  function toggleCollapse() {
    if (collapsed) {
      setCollapsedState(false)
      if (effective !== width) onWidthChange(effective)
    } else {
      setCollapsedState(true)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    event.stopPropagation()
    if (event.key === 'Escape') {
      if (drag !== null) {
        event.preventDefault()
        cancel(drag.pointer)
        if (event.currentTarget.hasPointerCapture(drag.pointer))
          event.currentTarget.releasePointerCapture(drag.pointer)
      }
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      if (drag === null) toggleCollapse()
      return
    }
    if (event.key === 'Home') {
      event.preventDefault()
      if (drag === null) {
        if (collapsed) setCollapsedState(false)
        if (effective !== min || collapsed) onWidthChange(min)
      }
      return
    }
    if (event.key === 'End') {
      event.preventDefault()
      if (drag === null) {
        if (collapsed) setCollapsedState(false)
        if (effective !== max || collapsed) onWidthChange(max)
      }
      return
    }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    if (drag !== null) return
    const step = event.shiftKey ? 64 : 16
    if (collapsed) {
      if (event.key === 'ArrowRight') {
        setCollapsedState(false)
        if (effective !== width) onWidthChange(effective)
      }
      return
    }
    const next = bound(effective + (event.key === 'ArrowRight' ? step : -step))
    if (next !== effective) onWidthChange(next)
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag !== null) return
    event.preventDefault()
    event.stopPropagation()
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    setDrag({
      pointer: event.pointerId,
      x: event.clientX,
      width: collapsed ? 0 : effective,
      collapsed,
    })
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (drag?.pointer !== event.pointerId) return
    const raw = drag.width + event.clientX - drag.x
    if (drag.collapsed && raw <= 0) setPreview(0)
    else setPreview(bound(raw))
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (drag?.pointer !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId)
    const raw = drag.width + event.clientX - drag.x
    const wasCollapsed = drag.collapsed
    setDrag(null)
    setPreview(undefined)
    if (wasCollapsed) {
      if (raw > 0) {
        setCollapsedState(false)
        onWidthChange(bound(raw))
      }
      return
    }
    const next = bound(raw)
    if (next !== effective) onWidthChange(next)
  }

  function onPointerCancel(event: PointerEvent<HTMLDivElement>) {
    if (drag?.pointer !== event.pointerId) return
    cancel(event.pointerId)
  }

  const overlay = bulkBar !== undefined && (
    <div className="pointer-events-none absolute inset-0 z-popover">
      <div data-chart-height="" className="sticky top-0">
        {bulkBar}
      </div>
    </div>
  )

  if (mode === 'leading')
    return (
      <div
        id={primaryId}
        className="relative flex min-h-full w-full min-w-0 overflow-x-clip overflow-y-visible"
      >
        {leading}
        {overlay}
      </div>
    )

  if (mode === 'trailing')
    return (
      <div className="relative flex min-h-full w-full min-w-0 overflow-x-clip overflow-y-visible">
        {overlay}
        {trailing}
      </div>
    )

  return (
    <div className="relative flex min-h-full w-full min-w-0 items-stretch overflow-x-clip overflow-y-visible">
      <div
        id={primaryId}
        ref={visibleLeading ? applyPaneWidth : undefined}
        data-split-leading=""
        className={
          visibleLeading
            ? 'w-(--pane-width) min-w-0 shrink-0 overflow-x-clip overflow-y-visible'
            : 'hidden'
        }
      >
        {visibleLeading ? leading : null}
      </div>
      {overlay}
      <div className="relative flex w-6 shrink-0 justify-center self-stretch bg-card">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border"
        />
        <BaseSeparator
          ref={separatorRef}
          aria-orientation="vertical"
          aria-controls={primaryId}
          aria-label={resizeLabel}
          aria-valuenow={current}
          aria-valuemin={collapsed ? 0 : min}
          aria-valuemax={max}
          tabIndex={0}
          data-grid-resize=""
          data-split-separator=""
          data-chart-height=""
          data-dragging={drag !== null ? '' : undefined}
          className="group sticky top-0 z-sticky flex w-6 cursor-col-resize items-center justify-center select-none hover:bg-primary/25 focus:bg-primary/25 focus:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-dragging:bg-primary/25 data-dragging:transition-none motion-safe:transition-colors motion-safe:duration-fast motion-safe:hover:delay-intent"
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onLostPointerCapture={onPointerCancel}
        >
          <span
            aria-hidden="true"
            data-split-pill=""
            className="h-8 w-1 rounded-xs bg-border group-hover:bg-ring group-data-dragging:bg-ring group-data-dragging:transition-none motion-safe:transition-colors motion-safe:duration-fast motion-safe:group-hover:delay-intent"
          />
        </BaseSeparator>
      </div>
      <div
        data-split-trailing=""
        className="min-w-0 grow overflow-x-clip overflow-y-visible"
      >
        {trailing}
      </div>
    </div>
  )
}
