import {
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react'
import type { useWindow } from '@aster/grid'
import { useEdgeScroll, TimelineLinkLabel } from '@aster/ui'
import {
  linkDrag,
  assertLinkKinds,
  type LinkBar,
  type LinkDrag,
  type LinkDragEvent,
} from './linking'
import { linkHit, type LinkLayout } from './link-layout'
import type { TimelineLinking, TimelineRow, TimelineDependency } from './types'
import type { ScheduleSession } from './schedule-session'
import { useRowEvent } from './bar-parts'

type Listener = () => void
function createLinkSession() {
  let drag: LinkDrag = null
  const listeners = new Set<Listener>()
  const rows = new Map<number, Listener>()
  function subscribe(listener: Listener) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  function watch(row: number, listener: Listener) {
    rows.set(row, listener)
    return () => {
      rows.delete(row)
    }
  }
  function send(event: LinkDragEvent) {
    const before = drag
    const { state, change } = linkDrag(before, event)
    if (before !== state) {
      drag = state
      for (const notify of listeners) notify()
      for (const index of new Set([
        before?.source.row,
        before?.target?.row,
        state?.source.row,
        state?.target?.row,
      ])) {
        if (index !== undefined) rows.get(index)?.()
      }
    }
    return change
  }
  return { subscribe, watch, send, read: () => drag }
}
export type LinkSession = ReturnType<typeof createLinkSession>
type Axis = ReturnType<typeof useWindow>
type Bounds = { left: number; top: number; width: number; height: number }
type Input = {
  links: TimelineLinking | undefined
  viewport: HTMLElement | null
  bounds: Bounds
  horizontal: Axis
  vertical: Axis
  layout: LinkLayout
  resultKey: string
  getRow: (row: number) => TimelineRow | undefined
  byBar: ReadonlyMap<string, readonly TimelineDependency[]> | undefined
  schedule: ScheduleSession
  activate: (source: LinkBar) => void
}

function advance(axis: Axis, delta: number, max: number) {
  const value = axis.offsets.getSnapshot()
  const next = Math.max(0, Math.min(max, value + Math.round(delta)))
  if (next !== value) axis.axis.scrollToOffset(next)
  return { next, moved: next !== value }
}

export function useLinkSession({
  links,
  viewport,
  bounds,
  horizontal,
  vertical,
  layout,
  resultKey,
  getRow,
  byBar,
  schedule,
  activate,
}: Input) {
  if (links) assertLinkKinds(links.kinds)
  const [session] = useState(createLinkSession)
  function sample(dx: number, dy: number, left: number, top: number) {
    const drag = session.read()
    if (!links || !drag || drag.resultKey !== resultKey) return false
    const h = advance(horizontal, dx, layout.canvasWidth - bounds.width)
    const v = advance(vertical, dy, vertical.view.totalSize - bounds.height)
    const u = left - bounds.left,
      w = top - bounds.top
    const x = h.next + u,
      y = v.next + w
    const hit =
      u >= 0 && u < bounds.width && w >= 0 && w < bounds.height
        ? linkHit(layout, getRow, x, y)
        : undefined
    session.send({
      type: 'move',
      resultKey,
      pointerId: drag.pointerId,
      x,
      y,
      hit,
      kinds: links.kinds,
      adjacent: byBar?.get(drag.source.bar.id),
    })
    return (dx === 0 && dy === 0) || h.moved || v.moved
  }
  const edge = useEdgeScroll(viewport, bounds, sample)
  function cancel(pointerId?: number) {
    const drag = session.read()
    if (!drag || (pointerId !== undefined && pointerId !== drag.pointerId))
      return
    edge.stop()
    session.send({ type: 'cancel' })
  }
  useLayoutEffect(() => {
    const drag = session.read()
    if (!drag) return
    const source = getRow(drag.source.row)
    if (
      !links ||
      drag.resultKey !== resultKey ||
      source?.kind !== 'item' ||
      source.bar?.id !== drag.source.bar.id ||
      source.bar.editable !== true
    )
      cancel()
  })
  function press(source: LinkBar, pointerId: number, x: number, y: number) {
    if (!links || session.read() || schedule.read().drag) return
    session.send({
      type: 'press',
      source,
      resultKey,
      pointerId,
      x,
      y,
      kinds: links.kinds,
    })
    activate(source)
    edge.move(x, y)
  }
  function move(pointerId: number, x: number, y: number) {
    if (session.read()?.pointerId === pointerId) edge.move(x, y)
  }
  function drop(pointerId: number, x: number, y: number) {
    move(pointerId, x, y)
    const drag = session.read()
    if (!links || !drag || drag.pointerId !== pointerId) return
    edge.stop()
    const change = session.send({
      type: 'drop',
      resultKey,
      pointerId,
      x: drag.x,
      y: drag.y,
      hit: linkHit(layout, getRow, drag.x, drag.y),
      kinds: links.kinds,
      adjacent: byBar?.get(drag.source.bar.id),
    })
    if (change && drag.target) links.onChange(change)
  }
  return {
    session,
    press: useRowEvent(press),
    cancel,
    handle: {
      move: useRowEvent(move),
      drop: useRowEvent(drop),
      cancel: useRowEvent(cancel),
    },
  }
}

export type LinkRole = 'source' | 'blocked' | 'target' | undefined
export function LinkItem({
  session,
  row,
  paint,
}: {
  session: LinkSession
  row: number
  paint: (role: LinkRole) => ReactNode
}) {
  function read(): LinkRole {
    const drag = session.read()
    if (drag?.source.row === row) return drag.blocked ? 'blocked' : 'source'
    return drag?.target?.row === row ? 'target' : undefined
  }
  function watch(listener: Listener) {
    return session.watch(row, listener)
  }
  const role = useSyncExternalStore(watch, read)
  return paint(role)
}

function idle() {
  return () => undefined
}
export function LinkLabel({
  session,
  links,
  position,
  horizontal,
  vertical,
  width,
  height,
}: {
  horizontal: Axis['offsets']
  vertical: Axis['offsets']
  width: number
  height: number
  session: LinkSession
  links: TimelineLinking
  position: (
    x: number,
    y: number,
    width: number,
  ) => (node: HTMLElement | null) => void
}) {
  const drag = useSyncExternalStore(session.subscribe, session.read)
  const left = useSyncExternalStore(
    drag ? horizontal.subscribe : idle,
    () => !!drag && drag.x - horizontal.getSnapshot() > width / 2,
  )
  const below = useSyncExternalStore(
    drag ? vertical.subscribe : idle,
    () => !!drag && drag.y - vertical.getSnapshot() < height / 2,
  )
  if (!drag) return null
  return (
    <TimelineLinkLabel
      left={left}
      below={below}
      ref={position(drag.x, drag.y, 1)}
      text={links.formatDraft(
        drag.source.bar.id,
        drag.target?.bar.id,
        drag.kind,
      )}
    />
  )
}
