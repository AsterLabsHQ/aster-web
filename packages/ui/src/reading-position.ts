import { watchMessages } from './agent-log-size'
import { position } from './edge-scroll'
import { rowHeight, scrollList } from './reorder-list/geometry'

export type ReadingState = {
  readonly following: boolean
  readonly unseenCount: number
}

export type RevealTarget = {
  readonly id: string
  readonly marked: boolean
}

type Anchor = {
  readonly id: string
  readonly row: HTMLElement
  readonly top: number
}

type Held =
  | {
      readonly kind: 'control'
      readonly element: HTMLElement
      readonly top: number
    }
  | { readonly kind: 'anchor' }

export function newEntryIds(
  nextIds: readonly string[],
  known: ReadonlySet<string>,
): readonly string[] {
  let lastKnown = -1
  for (let i = nextIds.length - 1; i >= 0; i -= 1) {
    const id = nextIds.at(i)
    if (id !== undefined && known.has(id)) {
      lastKnown = i
      break
    }
  }
  if (lastKnown === -1) return []
  return nextIds.slice(lastKnown + 1)
}

export function revealDelta(
  viewHeight: number,
  entryTop: number,
  entryHeight: number,
): number {
  if (viewHeight <= 0) return 0
  if (entryTop >= 0 && entryTop + entryHeight <= viewHeight) return 0
  if (entryHeight >= viewHeight) return Math.round(entryTop)
  return Math.round(entryTop - (viewHeight - entryHeight) / 2)
}

function offset(container: HTMLElement, entry: HTMLElement) {
  return position(container, 0, 0).y - position(entry, 0, 0).y
}

function atEnd(view: HTMLElement, content: HTMLElement) {
  const { top, height } = scrollList(view, 0)
  return Math.ceil(top) + height >= rowHeight(content) - 1
}

function keep(view: HTMLElement, element: HTMLElement, top: number) {
  const delta = Math.round(offset(view, element) - top)
  if (delta !== 0) scrollList(view, delta)
}

export function createReadingPosition(options?: {
  readonly startAtEnd?: boolean
}) {
  const startAtEnd = options?.startAtEnd === true
  const rows = new Map<string, HTMLElement>()
  const known = new Set<string>()
  let observeSize: ReturnType<typeof watchMessages> | undefined
  let currentView: HTMLElement | undefined
  let initialized = false
  let following = startAtEnd
  let anchor: Anchor | undefined
  let held: Held | undefined
  let lastFeedTop: number | undefined
  let lastFeedOffset: number | undefined
  let lastFeedHeight: number | undefined
  let currentIds: readonly string[] = []
  let unseen: string[] = []
  let revealed: RevealTarget | undefined

  function watch(element: HTMLElement, measure: () => void) {
    observeSize ??= watchMessages()
    return observeSize(element, measure)
  }

  function watchResize(element: HTMLElement, measure: () => void) {
    let skipInitial = true
    return watch(element, () => {
      if (skipInitial) {
        skipInitial = false
        return
      }
      measure()
    })
  }

  function track(id: string, element: HTMLElement) {
    rows.set(id, element)
    return () => {
      if (rows.get(id) === element) rows.delete(id)
    }
  }

  function pickAnchor(
    view: HTMLElement,
    ids: readonly string[],
  ): Anchor | undefined {
    const { height } = scrollList(view, 0)
    let first: Anchor | undefined
    let low = 0
    let high = ids.length
    // The rows stand in the order of their ids, so each step drops half of them.
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      const id = ids.at(middle)
      const row = id === undefined ? undefined : rows.get(id)
      if (id === undefined || !row) return undefined
      const top = offset(view, row)
      if (top + rowHeight(row) > 1) {
        first = { id, row, top }
        high = middle
      } else {
        low = middle + 1
      }
    }
    return first && first.top < height ? first : undefined
  }

  function recordGeometry(
    view: HTMLElement,
    content: HTMLElement,
    feed: HTMLElement,
  ) {
    lastFeedTop = offset(view, feed)
    lastFeedOffset = offset(content, feed)
    lastFeedHeight = rowHeight(feed)
  }

  function holdVisibleAnchor(view: HTMLElement) {
    if (anchor && rows.get(anchor.id) === anchor.row) {
      keep(view, anchor.row, anchor.top)
    }
  }

  function state(): ReadingState {
    return { following, unseenCount: unseen.length }
  }

  function finish(
    view: HTMLElement,
    content: HTMLElement,
    feed: HTMLElement,
    keepHeld = false,
  ): ReadingState {
    if (!keepHeld) held = undefined
    following = atEnd(view, content)
    if (following) unseen = []
    anchor = pickAnchor(view, currentIds)
    recordGeometry(view, content, feed)
    return state()
  }

  function scroll(
    view: HTMLElement,
    content: HTMLElement,
    feed: HTMLElement = content,
  ): ReadingState {
    return finish(view, content, feed)
  }

  function holdControl(control: HTMLElement) {
    const view = currentView
    if (!view) return
    const top = offset(view, control)
    const bottom = top + rowHeight(control)
    const { height } = scrollList(view, 0)
    held =
      bottom > 1 && top < height
        ? { kind: 'control', element: control, top }
        : { kind: 'anchor' }
  }

  function latest(
    view: HTMLElement,
    content: HTMLElement,
    feed: HTMLElement = content,
  ): ReadingState {
    unseen = []
    scrollList(view, rowHeight(content))
    return finish(view, content, feed)
  }

  function jumpToFirstUnseen(
    view: HTMLElement,
    content: HTMLElement,
    feed: HTMLElement = content,
  ): ReadingState {
    const firstId = unseen[0]
    unseen = []
    if (firstId !== undefined) {
      const target = rows.get(firstId)
      if (target) {
        const { height } = scrollList(view, 0)
        const margin = height > 32 ? 16 : 0
        keep(view, target, margin)
      }
    }
    return finish(view, content, feed)
  }

  function observe(
    view: HTMLElement,
    content: HTMLElement,
    ids: readonly string[],
    onState: (next: ReadingState) => void,
    reveal?: RevealTarget,
    feed: HTMLElement = content,
  ) {
    currentView = view
    currentIds = ids
    let initialEnd = false

    if (!initialized) {
      initialized = true
      for (const id of ids) known.add(id)
      if (startAtEnd) {
        following = true
        initialEnd = true
      } else {
        following = atEnd(view, content)
        anchor = pickAnchor(view, ids)
      }
      recordGeometry(view, content, feed)
    } else {
      const idSet = new Set(ids)
      const firstKnown = ids.findIndex((id) => known.has(id))
      const prepended = firstKnown > 0
      const appended = newEntryIds(ids, known)
      for (const id of ids) known.add(id)

      if (unseen.length > 0) {
        unseen = unseen.filter((id) => idSet.has(id))
      }

      if (prepended) {
        held = { kind: 'anchor' }
        if (appended.length > 0) unseen = [...unseen, ...appended]
      } else if (appended.length > 0 && !following) {
        unseen = [...unseen, ...appended]
      }

      if (anchor && rows.get(anchor.id) !== anchor.row) {
        anchor = pickAnchor(view, ids)
      }
    }

    if (reveal !== undefined && reveal !== revealed) {
      const target = rows.get(reveal.id)
      if (target) {
        revealed = reveal
        initialEnd = false
        const { height } = scrollList(view, 0)
        const delta = revealDelta(
          height,
          offset(view, target),
          rowHeight(target),
        )
        if (delta !== 0) scrollList(view, delta)
        unseen = unseen.filter((id) => id !== reveal.id)
        finish(view, content, feed)
      }
    }

    function reconcile() {
      const feedOffset = offset(content, feed)
      const feedHeight = rowHeight(feed)
      const moved =
        lastFeedOffset !== undefined &&
        Math.abs(feedOffset - lastFeedOffset) >= 0.5
      const grown =
        lastFeedHeight !== undefined &&
        Math.abs(feedHeight - lastFeedHeight) >= 0.5
      const startWasVisible = lastFeedTop !== undefined && lastFeedTop >= -0.5
      const toEnd = initialEnd
      initialEnd = false

      if (toEnd || (grown && following && !held)) {
        scrollList(view, rowHeight(content))
      } else if (held?.kind === 'control') {
        keep(view, held.element, held.top)
      } else if (held || grown || (moved && !startWasVisible)) {
        holdVisibleAnchor(view)
      }

      onState(finish(view, content, feed, held?.kind === 'control' && !grown))
    }

    const stopContent = watch(content, reconcile)
    if (feed === content) return stopContent
    const stopFeed = watchResize(feed, reconcile)
    return () => {
      stopContent()
      stopFeed()
    }
  }

  return {
    watch,
    track,
    holdControl,
    scroll,
    latest,
    jumpToFirstUnseen,
    observe,
  }
}

export type ReadingPosition = ReturnType<typeof createReadingPosition>
