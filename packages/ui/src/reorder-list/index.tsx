import { GripVertical } from '@aster/ui/icons'
import { cva } from 'class-variance-authority'
import { Menu } from '@base-ui/react/menu'
import {
  Fragment,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { position, useEdgeScroll } from '../edge-scroll'
import { MenuItem, MenuParts } from '../menu'
import { rowHeight, scrollList, setOffset } from './geometry'
import { moveItem, projectMove } from './order'

const gripButton = cva(
  'inline-flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent data-disabled:cursor-not-allowed data-disabled:opacity-60 motion-safe:transition-colors motion-safe:duration-fast',
  { variants: { dragging: { true: 'cursor-grabbing', false: 'cursor-grab' } } },
)

// The padding belongs to the measured row so the drag offsets include it.
const rowBox = cva('flex translate-y-(--reorder-y)', {
  variants: {
    tall: { true: 'items-start gap-2', false: 'items-center gap-2' },
    dragging: { true: 'rounded-sm bg-popover', false: '' },
  },
  compoundVariants: [
    { tall: true, class: 'px-1 py-2' },
    { tall: false, class: 'p-1' },
    { dragging: true, class: 'shadow-raised' },
    {
      dragging: false,
      class: 'motion-safe:transition-transform motion-safe:duration-base',
    },
  ],
})

type Item = {
  readonly id: string
  readonly name: string
  readonly disabled?: boolean | undefined
}

export type ReorderLabels = {
  move: (name: string) => string
  position: (name: string, position: number, total: number) => string
  up: string
  down: string
}

export type ReorderListProps<T extends Item> = {
  items: readonly T[]
  labels: ReorderLabels
  // For items that take several lines.
  tall?: boolean
  onReorder: (items: readonly T[]) => void
  renderRow: (item: T) => ReactNode
}

type Drag = {
  pointer: number
  from: number
  origin: number
  initialScroll: number
  height: number
  heights: number[]
}

function createRows() {
  const rows = new Map<string, HTMLElement>()
  return {
    attach(id: string, element: HTMLElement | null) {
      if (element) rows.set(id, element)
      else rows.delete(id)
    },
    height(item: Item) {
      const element = rows.get(item.id)
      return element ? rowHeight(element) : 0
    },
  }
}

function offset(distance: number) {
  return (element: HTMLElement | null) => {
    if (element) setOffset(element, distance)
  }
}

export function ReorderList<T extends Item>({
  items,
  labels,
  tall = false,
  renderRow,
  onReorder,
}: ReorderListProps<T>) {
  const [rows] = useState(createRows)
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null)
  const [drag, setDrag] = useState<Drag>()
  const [returning, setReturning] = useState(false)
  const [distance, setDistance] = useState(0)
  const [menu, setMenu] = useState<string>()
  const [moved, setMoved] = useState<{
    id: string
    announcement: string
    order: readonly T[]
  }>()
  const grip = useRef<HTMLButtonElement>(null)
  const preview = drag && projectMove(drag.heights, drag.from, distance)

  const edge = useEdgeScroll(
    viewport,
    { left: 0, top: 0, width: 0, height: drag?.height ?? 0 },
    (_, dy, _x, y) => {
      if (!viewport || !drag) return false
      const { top } = scrollList(viewport, dy)
      setDistance(y + top - drag.origin)
      return true
    },
  )

  useLayoutEffect(() => {
    if (!moved || !viewport) return
    grip.current?.focus({ preventScroll: true })
    const index = moved.order.findIndex((item) => item.id === moved.id)
    const heights = moved.order.map((item) => rows.height(item))
    const start = heights.slice(0, index).reduce((sum, value) => sum + value, 0)
    const { top, height } = scrollList(viewport, 0)
    const overflow = start + (heights.at(index) ?? 0) - height - top
    scrollList(viewport, start < top ? start - top : Math.max(0, overflow))
  }, [moved, viewport, rows])

  function move(from: number, to: number) {
    const item = items.at(from)
    if (!item || item.disabled === true) return
    const next = moveItem(items, from, to)
    if (items === next) return
    setMoved({
      id: item.id,
      announcement: labels.position(item.name, to + 1, next.length),
      order: next,
    })
    onReorder(next)
  }

  function start(event: PointerEvent<HTMLElement>, from: number) {
    if (!viewport || drag || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    const { height, top } = scrollList(viewport, 0)
    const origin = position(viewport, event.clientX, event.clientY).y + top
    setReturning(false)
    setDrag({
      pointer: event.pointerId,
      from,
      height,
      origin,
      initialScroll: top,
      heights: items.map((item) => rows.height(item)),
    })
  }

  function track(event: PointerEvent<HTMLElement>) {
    if (drag?.pointer === event.pointerId)
      edge.move(event.clientX, event.clientY)
  }

  function end(target: HTMLElement, pointer: number, canceled: boolean) {
    edge.stop()
    if (canceled && drag && viewport) {
      const { top } = scrollList(viewport, 0)
      scrollList(viewport, drag.initialScroll - top)
    }
    if (target.hasPointerCapture(pointer)) target.releasePointerCapture(pointer)
    setReturning(canceled)
    setDrag(undefined)
    setDistance(0)
  }

  function cancel(event: PointerEvent<HTMLElement>) {
    if (drag?.pointer === event.pointerId)
      end(event.currentTarget, event.pointerId, true)
  }

  function drop(event: PointerEvent<HTMLElement>, id: string) {
    if (!viewport || drag?.pointer !== event.pointerId) return
    const { top } = scrollList(viewport, 0)
    const delta =
      position(viewport, event.clientX, event.clientY).y + top - drag.origin
    const target = projectMove(drag.heights, drag.from, delta)
    end(event.currentTarget, event.pointerId, false)
    if (target && target.to !== drag.from) move(drag.from, target.to)
    else if (
      Math.max(Math.abs(delta), Math.abs(distance)) <
      (drag.heights.at(drag.from) ?? 0) / 8
    )
      setMenu(menu === id ? undefined : id)
  }

  function row(item: T, index: number) {
    const dragging = drag?.from === index
    const disabled = item.disabled === true || items.length === 1
    function attach(element: HTMLDivElement | null) {
      rows.attach(item.id, element)
      if (element) setOffset(element, preview?.shift(index) ?? 0)
    }
    const label = labels.move(item.name)
    function click(
      event: Parameters<NonNullable<Menu.Trigger.Props['onClick']>>[0],
    ) {
      if (event.detail > 0) event.preventBaseUIHandler()
    }
    function key(
      event: Parameters<NonNullable<Menu.Trigger.Props['onKeyDown']>>[0],
    ) {
      if (drag && event.key === 'Escape') {
        event.preventDefault()
        event.preventBaseUIHandler()
        event.stopPropagation()
        end(event.currentTarget, drag.pointer, true)
      }
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      event.preventBaseUIHandler()
      if (!drag && !disabled)
        move(index, event.key === 'ArrowUp' ? index - 1 : index + 1)
    }
    function handleStart(event: PointerEvent<HTMLElement>) {
      start(event, index)
    }
    function handleDrop(event: PointerEvent<HTMLElement>) {
      drop(event, item.id)
    }
    function mouseDown(
      event: Parameters<NonNullable<Menu.Trigger.Props['onMouseDown']>>[0],
    ) {
      event.preventBaseUIHandler()
    }
    function toggle(open: boolean) {
      if (open && disabled) return
      setMenu(open ? item.id : undefined)
    }
    function up() {
      move(index, index - 1)
    }
    function down() {
      move(index, index + 1)
    }
    const trigger = (
      <Menu.Trigger
        ref={moved?.id === item.id ? grip : undefined}
        data-reorder-grip=""
        aria-label={label}
        disabled={items.length === 1}
        aria-disabled={item.disabled === true ? true : undefined}
        data-disabled={disabled ? '' : undefined}
        className={gripButton({ dragging })}
        onPointerDown={disabled ? undefined : handleStart}
        onPointerMove={track}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onPointerUp={handleDrop}
        onMouseDown={mouseDown}
        onClick={click}
        onKeyDown={key}
      >
        <GripVertical size="sm" />
      </Menu.Trigger>
    )
    return (
      <Fragment key={item.id}>
        <div
          ref={attach}
          className={
            dragging
              ? 'relative z-sticky translate-y-(--reorder-y)'
              : drag || returning
                ? 'translate-y-(--reorder-y) motion-safe:transition-transform motion-safe:duration-base'
                : 'translate-y-(--reorder-y)'
          }
        >
          {/* Keep the pointer offset separate so only the remaining distance settles on release. */}
          <div
            ref={offset(dragging ? (preview?.remainder ?? 0) : 0)}
            className={rowBox({ tall, dragging })}
          >
            <MenuParts
              trigger={label}
              toolbarTrigger={
                tall ? (
                  <div className="flex h-control-sm shrink-0 items-center">
                    {trigger}
                  </div>
                ) : (
                  trigger
                )
              }
              label={label}
              open={!disabled && menu === item.id}
              onOpenChange={toggle}
            >
              <MenuItem disabled={index === 0} onSelect={up}>
                {labels.up}
              </MenuItem>
              <MenuItem disabled={index === items.length - 1} onSelect={down}>
                {labels.down}
              </MenuItem>
            </MenuParts>
            <div
              className={
                tall
                  ? 'min-w-0 flex-1'
                  : 'flex min-w-0 flex-1 items-center gap-2'
              }
            >
              {renderRow(item)}
            </div>
          </div>
        </div>
      </Fragment>
    )
  }

  return (
    <div
      ref={setViewport}
      data-aster-scroll=""
      className="min-h-0 overflow-y-auto"
    >
      {items.map(row)}
      <output className="sr-only">{moved?.announcement}</output>
    </div>
  )
}
