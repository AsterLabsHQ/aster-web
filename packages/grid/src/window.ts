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
  type RefObject,
} from 'react'
import { mountedIndices, type Bounds } from './navigation'

type Axis = Virtualizer<HTMLElement, HTMLElement>
type Snapshot = {
  readonly items: readonly Readonly<VirtualItem>[]
  readonly count: number
  readonly totalSize: number
  readonly range: Readonly<Bounds> | null
}

export function createWindowStore() {
  let snapshot: Snapshot = { items: [], count: -1, totalSize: 0, range: null }
  const listeners = new Set<() => void>()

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
  ) {
    // Virtual Core can reuse measurement storage between layouts.
    snapshot = {
      items: items.map((item) => ({ ...item })),
      count,
      totalSize,
      range: range === null ? null : { ...range },
    }
    for (const listener of listeners) listener()
  }

  function onChange(instance: Axis) {
    const items = instance.getVirtualItems()
    publish(
      items,
      instance.getTotalSize(),
      instance.range,
      instance.options.count,
    )
  }

  return { subscribe, getSnapshot: () => snapshot, publish, onChange }
}

// Core owns the lifecycle of the size observer even for non-scrolling probes.
export function useRect(ref: RefObject<HTMLElement | null>) {
  const [rect, setRect] = useState<Rect>({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const observer = new Virtualizer<HTMLElement, HTMLElement>({
      count: 0,
      estimateSize: () => 0,
      getScrollElement: () => ref.current,
      scrollToFn: () => undefined,
      observeElementOffset: () => undefined,
      observeElementRect: (instance) => observeElementRect(instance, setRect),
    })
    const dispose = observer._didMount()
    observer._willUpdate()
    return dispose
  }, [ref])
  return rect
}

function createViewport() {
  let notify: ((rect: Rect) => void) | undefined
  return {
    observe: (_: Axis, callback: (rect: Rect) => void) => {
      notify = callback
      return () => {
        notify = undefined
      }
    },
    resize: (width: number, height: number) => {
      notify?.({ width, height })
    },
  }
}

export function useWindow(
  ref: RefObject<HTMLElement | null>,
  count: number,
  active: number,
  estimateSize: (index: number) => number,
  overscan: number,
  size: number,
  horizontal: boolean,
  measurementKey: string,
) {
  const [store] = useState(createWindowStore)
  const rangeExtractor = useCallback(
    (range: Range) => mountedIndices(range, active),
    [active],
  )
  const [viewport] = useState(createViewport)
  const options = {
    count,
    horizontal,
    getScrollElement: () => null,
    estimateSize,
    enabled: size > 0,
    overscan,
    rangeExtractor,
    observeElementRect: viewport.observe,
    observeElementOffset,
    scrollToFn: elementScroll,
    onChange: store.onChange,
  }
  const [instance] = useState(
    () => new Virtualizer<HTMLElement, HTMLElement>(options),
  )
  const [axis] = useState(() => ({
    measureElement: (element: HTMLElement | null) => {
      instance.measureElement(element)
    },
    measure: () => {
      instance.measure()
    },
    scrollToIndex: (index: number, align: 'auto' | 'end' = 'auto') => {
      instance.scrollToIndex(index, { align })
    },
    scrollToOffset: (offset: number) => {
      instance.scrollToOffset(offset)
    },
  }))
  const view = useSyncExternalStore(store.subscribe, store.getSnapshot)

  useLayoutEffect(() => {
    instance.setOptions({ ...options, getScrollElement: () => ref.current })
  })
  useLayoutEffect(() => instance._didMount(), [instance])
  useLayoutEffect(() => {
    instance._willUpdate()
  })
  useLayoutEffect(() => {
    viewport.resize(horizontal ? size : 0, horizontal ? 0 : size)
  }, [size, horizontal, viewport])
  useLayoutEffect(() => {
    axis.measure()
  }, [axis, measurementKey])
  // A change to the retained index or layout can leave the visible range
  // unchanged. Core only notifies for scrolling and measurement changes.
  useLayoutEffect(() => {
    store.onChange(instance)
  }, [
    store,
    instance,
    active,
    count,
    horizontal,
    size,
    overscan,
    measurementKey,
  ])
  return { axis, view }
}
