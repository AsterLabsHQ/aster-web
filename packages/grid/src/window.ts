import {
  elementScroll,
  observeElementOffset,
  observeElementRect,
  Virtualizer,
  type Range,
  type Rect,
  type VirtualItem,
} from '@tanstack/virtual-core'
import {
  useCallback,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import { mountedIndices, type Bounds } from './navigation'

type Axis = Virtualizer<HTMLElement, HTMLElement>

type AxisTarget = Pick<
  Axis,
  | 'measureElement'
  | 'measure'
  | 'resizeItem'
  | 'indexFromElement'
  | 'elementsCache'
  | 'scrollToIndex'
  | 'scrollToOffset'
  | 'scrollOffset'
  | 'getOffsetForIndex'
  | 'getVirtualItemForOffset'
> & {
  readonly options: {
    readonly horizontal: boolean
    readonly count: number
    readonly scrollPaddingEnd: number
  }
  readonly getVirtualItems: () => readonly VirtualItem[]
}

export type WindowItem = Readonly<VirtualItem>

export type WindowSnapshot = {
  readonly measuredIndices?: ReadonlySet<number> | undefined
  readonly measurements?: ReadonlyMap<number, WindowItem> | undefined
  readonly items: readonly WindowItem[]
  readonly count: number
  readonly totalSize: number
  readonly range: Readonly<Bounds> | null
}

function sameItem(a: WindowItem | undefined, b: WindowItem) {
  return (
    a?.index === b.index &&
    a.key === b.key &&
    a.start === b.start &&
    a.end === b.end &&
    a.size === b.size &&
    a.lane === b.lane
  )
}

export function sameIndices(
  a: ReadonlySet<number> | undefined,
  b: ReadonlySet<number> | undefined,
) {
  if (a === b) return true
  if (!a || !b || a.size !== b.size) return false
  for (const i of a) if (!b.has(i)) return false
  return true
}

export type WindowAxis = {
  readonly indexAt: (offset: number) => number | undefined
  readonly measureElement: (element: HTMLElement | null) => void
  readonly measure: () => void
  readonly measureMounted: () => void
  readonly scrollToIndex: (
    index: number,
    align?: 'auto' | 'start' | 'center' | 'end',
  ) => void
  readonly scrollToOffset: (
    offset: number,
    behavior?: 'auto' | 'smooth',
  ) => void
  readonly revealRange: (start: number, end: number) => void
  readonly revealItemSubRange: (
    index: number,
    subStart: number,
    subEnd: number,
  ) => void
}

export function createWindowStore() {
  let snapshot: WindowSnapshot = {
    items: [],
    count: -1,
    totalSize: 0,
    range: null,
  }
  const listeners = new Set<() => void>()

  function notify() {
    for (const listener of listeners) listener()
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }

  function publish(
    items: readonly VirtualItem[],
    totalSize: number,
    range: Bounds | null,
    count: number,
    measurements?: ReadonlyMap<number, WindowItem>,
    indices?: ReadonlySet<number>,
  ) {
    const sameItems =
      items.length === snapshot.items.length &&
      items.every((item, i) => sameItem(snapshot.items.at(i), item))
    const previous = snapshot.measuredIndices
    const unchangedIndices = sameIndices(indices, previous)
    const sameMeasurements =
      measurements === snapshot.measurements ||
      (measurements !== undefined &&
        measurements.size === snapshot.measurements?.size &&
        [...measurements].every(([i, item]) =>
          sameItem(snapshot.measurements?.get(i), item),
        ))
    if (
      sameItems &&
      unchangedIndices &&
      sameMeasurements &&
      count === snapshot.count &&
      totalSize === snapshot.totalSize &&
      range?.startIndex === snapshot.range?.startIndex &&
      range?.endIndex === snapshot.range?.endIndex
    )
      return

    // Core can reuse measurement storage between layouts.
    snapshot = {
      measurements: sameMeasurements ? snapshot.measurements : measurements,
      measuredIndices: unchangedIndices ? previous : indices,
      items: sameItems ? snapshot.items : items.map((item) => ({ ...item })),
      count,
      totalSize,
      range: range === null ? null : { ...range },
    }
    notify()
  }

  let previousCache: readonly VirtualItem[] | undefined
  let requested: ReadonlySet<number> | undefined
  function onChange(instance: Axis, indices?: ReadonlySet<number>) {
    const items = instance.getVirtualItems()
    let measurements = snapshot.measurements
    if (!indices) measurements = undefined
    else if (
      indices !== requested ||
      previousCache !== instance.measurementsCache
    ) {
      const copy = new Map<number, WindowItem>()
      for (const i of indices) {
        const item = instance.measurementsCache.at(i)
        if (item) copy.set(i, { ...item })
      }
      measurements = copy
    }
    previousCache = instance.measurementsCache
    requested = indices
    publish(
      items,
      instance.getTotalSize(),
      instance.range,
      instance.options.count,
      measurements,
      indices,
    )
  }

  return {
    subscribe,
    getSnapshot: () => snapshot,
    publish,
    onChange,
  }
}

export function useObservedRef<T extends HTMLElement = HTMLElement>() {
  const [node, setNode] = useState<T | null>(null)
  return { node, attach: setNode }
}

const ZERO_RECT: Rect = { width: 0, height: 0 }

function createRectStore() {
  let current: { readonly element: HTMLElement | null; readonly rect: Rect } = {
    element: null,
    rect: ZERO_RECT,
  }
  const listeners = new Set<() => void>()
  function notify() {
    for (const listener of listeners) listener()
  }
  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }
  function getSnapshot() {
    return current
  }
  function update(element: HTMLElement, rect: Rect) {
    if (
      current.element === element &&
      current.rect.width === rect.width &&
      current.rect.height === rect.height
    )
      return
    current = { element, rect }
    notify()
  }
  function clear(element: HTMLElement) {
    if (current.element !== element) return
    current = { element: null, rect: ZERO_RECT }
    notify()
  }
  return { subscribe, getSnapshot, update, clear }
}

// Core owns the lifecycle of the size observer even for non-scrolling probes.
// Our own name: callers do not know the library that measures.
export type Size = { readonly width: number; readonly height: number }
export function useRect(element: HTMLElement | null): Size {
  const [store] = useState(createRectStore)
  useLayoutEffect(() => {
    if (element === null) return
    const observer = new Virtualizer<HTMLElement, HTMLElement>({
      count: 0,
      estimateSize: () => 0,
      getScrollElement: () => element,
      scrollToFn: () => undefined,
      observeElementOffset: () => undefined,
      observeElementRect: (instance) =>
        observeElementRect(instance, (next) => {
          store.update(element, next)
        }),
    })
    const dispose = observer._didMount()
    observer._willUpdate()
    return () => {
      dispose()
      store.clear(element)
    }
  }, [element, store])
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot)
  return state.element === element ? state.rect : ZERO_RECT
}

export function computeRevealOffset(
  rangeStart: number,
  rangeEnd: number,
  viewStart: number,
  viewportSize: number,
): number | null {
  if (viewportSize <= 0) return null
  const viewEnd = viewStart + viewportSize
  if (rangeStart >= viewStart && rangeEnd <= viewEnd) return null
  const span = rangeEnd - rangeStart
  const target =
    span >= viewportSize || rangeStart < viewStart
      ? rangeStart
      : rangeEnd - viewportSize
  return Math.max(0, target)
}

function revealBounds(
  instance: Pick<AxisTarget, 'scrollOffset' | 'scrollToOffset'>,
  viewportSize: number,
  rangeStart: number,
  rangeEnd: number,
) {
  const next = computeRevealOffset(
    rangeStart,
    rangeEnd,
    instance.scrollOffset ?? 0,
    viewportSize,
  )
  if (next !== null) instance.scrollToOffset(next)
}

function createViewport() {
  let notify: ((rect: Rect) => void) | undefined
  let current: Rect = { width: 0, height: 0 }
  return {
    observe: (_: Axis, callback: (rect: Rect) => void) => {
      notify = callback
      if (current.width > 0 || current.height > 0) callback(current)
      return () => {
        notify = undefined
      }
    },
    resize: (width: number, height: number) => {
      current = { width, height }
      notify?.(current)
    },
    size: (horizontal: boolean) =>
      horizontal ? current.width : current.height,
  }
}

export type WindowOffsets = {
  readonly subscribe: (notify: () => void) => () => void
  readonly getSnapshot: () => number
}

export type WindowPosition =
  { readonly index: number; readonly top: number } | { readonly offset: number }

function createOffsetObserver() {
  let current = 0
  const subscribers = new Set<() => void>()
  const offsets: WindowOffsets = {
    subscribe(notify) {
      subscribers.add(notify)
      return () => {
        subscribers.delete(notify)
      }
    },
    getSnapshot: () => current,
  }
  function publish(offset: number) {
    if (offset === current) return
    current = offset
    for (const notify of subscribers) notify()
  }
  let listener: ((offset: number) => void) | undefined
  let report: ((offset: number, isScrolling: boolean) => void) | undefined
  return {
    offsets,
    observe: (
      inst: Axis,
      cb: (offset: number, isScrolling: boolean) => void,
    ) => {
      report = (offset, isScrolling) => {
        // Core reads the scroll bounds before the strip writes its translation.
        cb(offset, isScrolling)
        if (offset === current) return
        publish(offset)
        listener?.(offset)
      }
      const dispose = observeElementOffset(inst, report)
      return () => {
        report = undefined
        dispose?.()
      }
    },
    restore(instance: Axis, position: WindowPosition) {
      let target: number
      if ('offset' in position) target = position.offset
      else {
        // A reorder can place the anchor outside the mounted range.
        instance.getVirtualItems()
        const item = instance.measurementsCache.at(position.index)
        if (!item) return current
        target = item.start - position.top
      }
      if (target === current && target === instance.scrollOffset) return current
      const next = instance.getOffsetForAlignment(target, 'start')
      if (next !== current || next !== instance.scrollOffset) {
        instance.scrollToOffset(next)
        // The native event can arrive after paint. Publish the new window now.
        report?.(next, false)
      }
      return current
    },
    setListener: (next: ((offset: number) => void) | undefined) => {
      listener = next
    },
    reset: () => {
      publish(0)
      listener?.(0)
    },
  }
}

export function createWindowAxis(
  instance: AxisTarget,
  viewportSize: (horizontal: boolean) => number,
): WindowAxis {
  return {
    indexAt: (offset) => instance.getVirtualItemForOffset(offset)?.index,
    measureElement: (target: HTMLElement | null) => {
      instance.measureElement(target)
    },
    measure: () => {
      instance.measure()
    },
    // For rows. A part that keeps its size does not report it again. After a change of the
    // rows another one can stand at its place, and core skips it during a scroll.
    measureMounted: () => {
      for (const part of [...instance.elementsCache.values()]) {
        const height = part.offsetHeight
        // One that is on its way out has no height.
        if (height === 0) continue
        instance.measureElement(part)
        instance.resizeItem(instance.indexFromElement(part), height)
      }
    },
    scrollToIndex: (
      index: number,
      align: 'auto' | 'start' | 'center' | 'end' = 'auto',
    ) => {
      instance.scrollToIndex(index, { align })
    },
    scrollToOffset: (offset: number, behavior: 'auto' | 'smooth' = 'auto') => {
      instance.scrollToOffset(offset, { behavior })
    },
    revealRange: (start: number, end: number) => {
      revealBounds(
        instance,
        viewportSize(instance.options.horizontal) -
          instance.options.scrollPaddingEnd,
        start,
        end,
      )
    },
    revealItemSubRange: (index: number, subStart: number, subEnd: number) => {
      if (index < 0 || index >= instance.options.count) return
      const mounted = instance
        .getVirtualItems()
        .find((item) => item.index === index)
      const itemStart =
        mounted?.start ?? instance.getOffsetForIndex(index, 'start')?.[0]
      if (itemStart === undefined) {
        instance.scrollToIndex(index, { align: 'auto' })
        return
      }
      revealBounds(
        instance,
        viewportSize(instance.options.horizontal) -
          instance.options.scrollPaddingEnd,
        itemStart + subStart,
        itemStart + subEnd,
      )
    },
  }
}

// A backward scroll can also expose skeletons above the reading point.
class AnchoredWindow extends Virtualizer<HTMLElement, HTMLElement> {
  override shouldAdjustScrollPositionOnItemSizeChange = (item: VirtualItem) =>
    item.end <= (this.scrollOffset ?? 0)
}

// Normal-flow rows can move before the resize observer delivers their sizes.
class CallerAnchoredWindow extends Virtualizer<HTMLElement, HTMLElement> {
  override shouldAdjustScrollPositionOnItemSizeChange = () => false
}

export function useWindow(
  element: HTMLElement | null,
  count: number,
  active: number,
  estimateSize: (index: number) => number,
  overscan: number,
  size: number,
  horizontal: boolean,
  measurementKey: string,
  onOffset?: (offset: number) => void,
  measureIndices?: ReadonlySet<number>,
  paddingEnd = 0,
  layout?: {
    readonly start: number
    readonly inset?: number
    readonly preserveAnchor?: boolean
  },
): {
  readonly axis: WindowAxis
  readonly view: WindowSnapshot
  readonly offsets: WindowOffsets
  readonly restorePosition: (position: WindowPosition) => number
} {
  const [store] = useState(createWindowStore)
  const rangeExtractor = useCallback(
    (range: Range) => mountedIndices(range, active),
    [active],
  )
  const [viewport] = useState(createViewport)
  const [offsetObserver] = useState(createOffsetObserver)
  const options = {
    count,
    paddingEnd,
    paddingStart: layout?.inset ?? 0,
    scrollMargin: layout?.start ?? 0,
    scrollPaddingEnd: paddingEnd,
    horizontal,
    getScrollElement: () => element,
    estimateSize,
    enabled: element !== null && size > 0,
    overscan,
    rangeExtractor,
    observeElementRect: viewport.observe,
    observeElementOffset: offsetObserver.observe,
    scrollToFn: elementScroll,
    useAnimationFrameWithResizeObserver: true,
    onChange: (axis: Axis) => {
      store.onChange(axis, measureIndices)
    },
  }
  const [instance] = useState(() =>
    layout?.preserveAnchor === true
      ? new AnchoredWindow(options)
      : layout?.preserveAnchor === false
        ? new CallerAnchoredWindow(options)
        : new Virtualizer<HTMLElement, HTMLElement>(options),
  )
  const [axis] = useState<WindowAxis>(() =>
    createWindowAxis(instance, viewport.size),
  )
  const view = useSyncExternalStore(store.subscribe, store.getSnapshot)

  useLayoutEffect(() => {
    offsetObserver.setListener(onOffset)
    instance.setOptions(options)
  })
  useLayoutEffect(() => {
    if (element === null) {
      offsetObserver.reset()
      instance._willUpdate()
      return
    }
    const dispose = instance._didMount()
    instance._willUpdate()
    return dispose
  }, [instance, element, offsetObserver])
  useLayoutEffect(() => {
    instance._willUpdate()
  })
  useLayoutEffect(() => {
    viewport.resize(horizontal ? size : 0, horizontal ? 0 : size)
  }, [size, horizontal, viewport])
  useLayoutEffect(() => {
    axis.measure()
    axis.measureMounted()
  }, [axis, measurementKey])
  // A change to the retained index or layout can leave the visible range
  // unchanged. Core only notifies for scrolling and measurement changes.
  useLayoutEffect(() => {
    store.onChange(instance, measureIndices)
  }, [
    store,
    instance,
    element,
    active,
    count,
    horizontal,
    size,
    overscan,
    measurementKey,
    measureIndices,
    paddingEnd,
    layout?.start,
    layout?.inset,
  ])
  const restorePosition = useCallback(
    (position: WindowPosition) => offsetObserver.restore(instance, position),
    [instance, offsetObserver],
  )
  return { axis, view, offsets: offsetObserver.offsets, restorePosition }
}
