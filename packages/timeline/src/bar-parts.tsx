import type { WindowAxis } from '@aster/grid'
import {
  Skeleton,
  TimelineRowSurface,
  TimelineRowPart,
  TimelineRowPlaceholder,
  type TimelineBarTier,
  type TimelineItemCardPayload,
} from '@aster/ui'
import { memo, useLayoutEffect, useState, type ReactNode } from 'react'
import {
  setBarX,
  setBarWidth,
  setLabelX,
  setLaneY,
  setLaneHeight,
} from './geometry'
import { barContentTier } from './packing'
import type { HitGeometry } from './scale'
import type { TimelineBar } from './types'

// Row handlers need the latest committed window even when the row skipped rendering.
export function useRowEvent<Args extends unknown[], Result>(
  fn: (...args: Args) => Result,
) {
  const [event] = useState(() => {
    let handler = fn
    return {
      call: (...args: Args) => handler(...args),
      update(next: typeof fn) {
        handler = next
      },
    }
  })
  useLayoutEffect(() => {
    event.update(fn)
  })
  return event.call
}

export type Span = { readonly start: number; readonly end: number } | null

export function isRectInSpan(
  rect: HitGeometry,
  span: { readonly start: number; readonly end: number },
  active: boolean,
): boolean {
  if (active) return true
  return rect.x + rect.width >= span.start && rect.x <= span.end
}

export function itemCardPayload(
  bar: TimelineBar,
  editDatesLabel?: string,
  onEditDates?: (focusVisible: boolean) => void,
): TimelineItemCardPayload {
  const { detail } = bar
  return {
    kind: 'item',
    editDatesLabel,
    onEditDates,
    title: bar.title,
    typeFieldLabel: detail.typeFieldLabel,
    typeLabel: bar.typeLabel,
    typeHue: bar.typeHue,
    nodeFieldLabel: bar.node !== undefined ? detail.nodeFieldLabel : undefined,
    nodeLabel: bar.node?.label,
    nodeHue: bar.node?.hue,
    colorFieldLabel: bar.color?.field?.name,
    colorLabel: bar.color?.field?.value,
    colorHue: bar.color?.hue,
    countFieldLabel:
      bar.trailingCount !== undefined ? detail.countFieldLabel : undefined,
    countValue: bar.trailingCount !== undefined ? detail.countText : undefined,
    filterFieldLabel: bar.dimmed === true ? detail.filterFieldLabel : undefined,
    filterStateText: bar.dimmed === true ? detail.filterStateText : undefined,
    ownerLabel: detail.ownerLabel,
    ownerName: detail.owner.name,
    ownerId: detail.owner.memberId,
    ownerSrc: detail.owner.src,
    ownerAgent: detail.owner.agent === true,
    estimateLabel: detail.estimateLabel,
    estimate: detail.estimate,
    scheduleLabel: detail.scheduleLabel,
    schedule: detail.schedule,
    links: detail.links,
    criticalLabel: detail.criticalLabel,
    criticalText: detail.criticalText,
    closeLabel: detail.closeLabel,
  }
}

export function tickRect(x: number, width: number) {
  return (element: HTMLElement | null) => {
    if (!element) return
    setBarX(element, x)
    setBarWidth(element, width)
  }
}

// Keeps the dates of a draft inside what is visible of the row.
export function draftLabel(
  { x, width }: { readonly x: number; readonly width: number },
  left: number,
  right: number,
) {
  const toRight = x + width / 2 > (left + right) / 2
  const offset = toRight
    ? Math.min(0, right - x - width)
    : Math.max(0, left - x)
  return {
    right: toRight,
    ref: (element: HTMLElement | null) => {
      if (element) setLabelX(element, offset)
    },
  }
}

export function barCellRect(x: number, y: number, width: number) {
  return (element: HTMLElement | null) => {
    if (!element) return
    setBarX(element, x)
    setLaneY(element, y)
    setBarWidth(element, width)
  }
}

export function barWidthRef(width: number) {
  return (element: HTMLElement | null) => {
    if (element) setBarWidth(element, width)
  }
}

export function todayPositionRef(x: number) {
  return (element: HTMLElement | null) => {
    if (element) setBarX(element, x)
  }
}

export function resolveBarTier(
  paintWidth: number | undefined,
  barHeight: number,
  bar: TimelineBar,
): TimelineBarTier {
  if (paintWidth === undefined) return 'mark-only'
  return barContentTier({
    width: paintWidth,
    barHeight,
    typeLabel: bar.typeLabel,
    nodeLabel: bar.node?.label,
    hasCount: bar.trailingCount !== undefined,
  })
}

export function barDomId(prefix: string, row: number, barId: string) {
  return prefix + '-bar-' + String(row) + '-' + barId
}

// Says in words what the active bar is.
export function noteDomId(prefix: string) {
  return prefix + '-active-desc'
}

export function triggerDomId(prefix: string, row: number, barId: string) {
  return prefix + '-trigger-' + String(row) + '-' + barId
}

type Position = {
  opened?: boolean | undefined
  index: number
  start: number
  active: boolean
  size: 'lane' | 'group' | 'item'
  height: number | undefined
}

export function positionRow(start: number, height: number | undefined) {
  return (element: HTMLElement | null) => {
    if (!element) return
    setLaneY(element, start)
    if (height !== undefined) setLaneHeight(element, height)
  }
}

export const RowSurface = memo(function RowSurface({
  start,
  height,
  index,
  size,
  active,
  opened,
}: Position) {
  return (
    <TimelineRowSurface
      opened={opened}
      ref={positionRow(start, height)}
      index={index}
      size={size}
      active={active}
    />
  )
})

export function RowCells({
  opened,
  start,
  height,
  index,
  size,
  active,
  busy,
  label,
  measureElement,
  children,
}: Position & {
  busy: boolean
  label: string | undefined
  measureElement: WindowAxis['measureElement'] | undefined
  children?: ReactNode
}) {
  const position = positionRow(start, height)
  function measure(element: HTMLElement | null) {
    position(element)
    measureElement?.(element)
  }
  return (
    <TimelineRowPart
      opened={opened}
      ref={measure}
      index={index}
      label={label}
      size={size}
      active={active}
      busy={busy}
    >
      {children ?? (
        <TimelineRowPlaceholder>
          {busy ? <Skeleton shape="block" size="xs" /> : undefined}
        </TimelineRowPlaceholder>
      )}
    </TimelineRowPart>
  )
}
