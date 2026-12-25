import { Fieldset } from '@base-ui/react/fieldset'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  useLayoutEffect,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { BulkSpace } from './grid-frame'
import { useHoverGuard } from './hover-guard'
import { TooltipPortal } from './tooltip'
import type { Part } from './board-data'
import { type BoardGesture, createActions, actions } from './board-actions'
import { createHints, hints } from './board-hints'
import { CardProbe, Placeholder } from './board-window'
import { laneFocus } from './board-focus'

function titleClipped(element: Element) {
  return element.scrollHeight > element.clientHeight
}

function renderHint({ payload }: { payload: string | undefined }) {
  return payload === undefined ? null : <TooltipPortal content={payload} />
}

export function BoardFrame({
  label,
  ref,
  onKeyDown,
  trackRef,
  expandedRef,
  collapsedRef,
  insetRef,
  gapRef,
  headerRef,
  laneRef,
  estimateRef,
  bulkProbe,
  children,
  bulk,
  gesture,
  announcement,
  overlay,
}: Part & {
  label: string
  onKeyDown: (event: KeyboardEvent) => void
  trackRef: Ref<HTMLDivElement>
  expandedRef: Ref<HTMLDivElement>
  collapsedRef: Ref<HTMLDivElement>
  insetRef: Ref<HTMLDivElement>
  gapRef: Ref<HTMLDivElement>
  headerRef: Ref<HTMLDivElement>
  laneRef?: Ref<HTMLDivElement> | undefined
  estimateRef: Ref<HTMLDivElement>
  bulkProbe?: Ref<HTMLDivElement> | undefined
  bulk?: ReactNode
  announcement: string
  gesture?: BoardGesture | undefined
  overlay?: ReactNode
}) {
  const [handles] = useState(createHints)
  const [within, setWithin] = useState(false)
  function enter() {
    setWithin(true)
  }
  function leave() {
    setWithin(false)
  }
  const [commands] = useState(createActions)
  useLayoutEffect(() => {
    commands.bind(gesture)
  }, [commands, gesture])
  const { scrolled, dismissHover, onPointerMove, cancelStaleHover } =
    useHoverGuard()
  function context(event: MouseEvent) {
    if (gesture?.touching() === true) event.preventDefault()
  }
  function track(event: PointerEvent<HTMLDivElement>) {
    onPointerMove(event)
    gesture?.move(event)
  }
  function scroll() {
    dismissHover()
    gesture?.refresh()
  }
  function show(open: boolean, details: Tooltip.Root.ChangeEventDetails) {
    if (cancelStaleHover(open, details)) return
    if (open && (!details.trigger || !titleClipped(details.trigger)))
      details.cancel()
  }
  useLayoutEffect(() => {
    if (!scrolled) return
    if (handles.titles.isOpen) handles.titles.close()
    if (handles.values.isOpen) handles.values.close()
  }, [scrolled, handles])
  return (
    <div className="relative h-full min-w-0">
      <Fieldset.Root
        onKeyDown={onKeyDown}
        onFocus={laneRef ? enter : undefined}
        onBlur={laneRef ? leave : undefined}
        aria-label={label}
        className="relative h-full min-w-0 bg-background"
      >
        <div aria-hidden="true" className="sr-only">
          <div ref={expandedRef} className="flex h-3 w-max pr-3">
            <div className="w-72" />
          </div>
          <div ref={collapsedRef} className="flex h-3 w-max pr-3">
            <div className="w-11" />
          </div>
          <div ref={insetRef} className="size-4" />
          <CardProbe ref={gapRef} />
          <div ref={headerRef} className="h-control-xl" />
          {laneRef && <div ref={laneRef} className="h-control-lg" />}
          <div className="w-72">
            <CardProbe ref={estimateRef}>
              <Placeholder />
            </CardProbe>
          </div>
          {bulkProbe && <BulkSpace ref={bulkProbe} />}
        </div>
        <div
          ref={ref}
          data-aster-scroll=""
          tabIndex={-1}
          onPointerMove={track}
          onPointerLeave={track}
          onContextMenu={context}
          onPointerUp={gesture?.end}
          onPointerCancel={gesture?.end}
          onLostPointerCapture={gesture?.end}
          onScrollCapture={scroll}
          data-board-swimlanes={laneRef ? '' : undefined}
          className={
            laneRef
              ? 'absolute inset-0 overflow-auto'
              : 'absolute inset-0 overflow-x-auto overflow-y-hidden'
          }
        >
          <hints.Provider value={handles}>
            <div
              ref={trackRef}
              data-board-lanes={laneRef ? '' : undefined}
              className={
                laneRef
                  ? 'relative w-(--spacer-width)'
                  : 'relative h-full w-(--spacer-width)'
              }
            >
              <actions.Provider value={gesture ? commands : null}>
                <laneFocus.Provider value={within}>
                  {children}
                </laneFocus.Provider>
              </actions.Provider>
            </div>
            {overlay}
          </hints.Provider>
        </div>

        <Tooltip.Root handle={handles.titles} onOpenChange={show}>
          {renderHint}
        </Tooltip.Root>
        <Tooltip.Root handle={handles.values} onOpenChange={cancelStaleHover}>
          {renderHint}
        </Tooltip.Root>
      </Fieldset.Root>
      <output className="sr-only">{announcement}</output>
      {bulk}
    </div>
  )
}

export function BoardHeadings({ children }: { children: ReactNode }) {
  return (
    <div
      data-board-headings=""
      className="sticky top-0 z-sticky h-control-xl bg-background"
    >
      {children}
    </div>
  )
}

export function BoardSpace({
  ref,
  horizontal,
}: {
  ref: Ref<HTMLDivElement>
  horizontal: boolean
}) {
  return (
    <div
      aria-hidden="true"
      ref={ref}
      className={
        horizontal ? 'w-(--spacer-width) shrink-0' : 'h-(--grid-height)'
      }
    />
  )
}

export function BoardTrack({ ref, children }: Part) {
  return (
    <div ref={ref} className="relative h-(--grid-height)">
      {children}
    </div>
  )
}
