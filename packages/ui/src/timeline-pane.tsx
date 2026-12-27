import {
  createContext,
  useContext,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { hoverScrollContext } from './hover-guard'
import { useHorizontalPanBridge } from './pan-bridge'
import { chartFrame, markPaneFocus } from './pane-focus'
import { PaneFocusRing } from './pane-focus-ring'

export function useTimelineFocus() {
  const [node, setNode] = useState<HTMLTableElement | null>(null)
  function focus(focusVisible = true) {
    node?.focus({ preventScroll: true, focusVisible })
  }
  return { node, attach: setNode, focus }
}

export const hoverBarContext = createContext<
  ((bar: string | undefined) => void) | null
>(null)

export function TimelinePane({
  viewportRef,
  viewportNode,
  panStrip,
  upperTrackRef,
  lowerTrackRef,
  bgTrackRef,
  bodyHeightRef,
  bodyTrackRef,
  paneRef,
  todayRef,
  label,
  rowCount,
  colCount,
  activeBarId,
  activeDescId,
  activeBarDescription,
  onKey,
  onFocus,
  upperTicks,
  lowerTicks,
  nonWorkingMarks,
  linkLabel,
  rowSurfaces,
  openedRef,
  showTodayLine,
  renderLinks,
  children,
}: {
  viewportRef: Ref<HTMLDivElement>
  viewportNode: HTMLDivElement | null
  panStrip: HTMLElement | null
  upperTrackRef: Ref<HTMLDivElement>
  lowerTrackRef: Ref<HTMLDivElement>
  bgTrackRef: Ref<HTMLDivElement>
  bodyHeightRef: Ref<HTMLDivElement>
  bodyTrackRef: Ref<HTMLTableSectionElement>
  paneRef: Ref<HTMLTableElement>
  todayRef: Ref<HTMLDivElement>
  label: string
  rowCount: number
  colCount: number
  activeBarId: string | undefined
  activeDescId: string
  activeBarDescription: string | undefined
  onKey: (event: KeyboardEvent<HTMLElement>) => void
  onFocus?: (() => void) | undefined
  upperTicks: ReactNode
  lowerTicks: ReactNode
  nonWorkingMarks: ReactNode
  linkLabel?: ReactNode
  rowSurfaces: ReactNode
  openedRef?: Ref<HTMLDivElement> | undefined
  renderLinks?:
    ((hover: string | undefined, focused: boolean) => ReactNode) | undefined
  showTodayLine: boolean
  children: ReactNode
}) {
  useHorizontalPanBridge(viewportNode, panStrip, true)

  const [hover, setHover] = useState<string>()
  const chart = useContext(chartFrame)
  const [focused, setFocused] = useState(false)
  const scrolled = useContext(hoverScrollContext)
  if (scrolled && hover !== undefined) setHover(undefined)
  function keyPane(event: KeyboardEvent<HTMLTableElement>) {
    setHover(undefined)
    onKey(event)
  }
  function blurPane() {
    if (chart) markPaneFocus(chart.frame.current, false)
    if (renderLinks) setFocused(false)
  }
  function focusPane(event: PointerEvent<HTMLTableElement>) {
    if (event.button !== 0 || event.target === event.currentTarget) return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true, focusVisible: false })
  }

  function handleFocus(event: FocusEvent<HTMLTableElement>) {
    if (chart) markPaneFocus(chart.frame.current, true)
    if (event.target !== event.currentTarget) return
    setHover(undefined)
    if (renderLinks) setFocused(true)
    onFocus?.()
  }

  return (
    <div
      ref={viewportRef}
      data-testid="timeline-viewport"
      data-timeline-viewport=""
      className="flex min-h-full min-w-0 grow flex-col overflow-x-clip overflow-y-visible bg-card"
    >
      <div
        data-timeline-header=""
        className="sticky top-0 z-sticky flex w-full shrink-0 flex-col overflow-x-clip border-b border-border-subtle bg-sunken text-caption select-none"
      >
        <div
          data-timeline-tier-upper=""
          className="relative w-full grow overflow-x-clip border-b border-border-subtle"
        >
          <div
            ref={upperTrackRef}
            className="relative h-full w-(--timeline-width) translate-x-(--timeline-x)"
          >
            {upperTicks}
          </div>
        </div>
        <div
          data-timeline-tier-lower=""
          className="relative w-full grow overflow-x-clip"
        >
          <div
            ref={lowerTrackRef}
            className="relative h-full w-(--timeline-width) translate-x-(--timeline-x)"
          >
            {lowerTicks}
          </div>
        </div>
      </div>
      <div
        ref={bodyHeightRef}
        className="relative h-(--timeline-height) w-full shrink-0 grow overflow-x-clip"
      >
        <div
          ref={bgTrackRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-(--timeline-width) translate-x-(--timeline-x)"
        >
          {nonWorkingMarks}
          {rowSurfaces}
          {showTodayLine && (
            <div
              ref={todayRef}
              data-timeline-today=""
              className="pointer-events-none absolute inset-y-0 left-0 w-0.5 translate-x-(--bar-x) bg-timeline-today"
            />
          )}
          {renderLinks?.(hover, focused)}
        </div>
        {activeBarDescription !== undefined && (
          <div id={activeDescId} className="sr-only">
            {activeBarDescription}
          </div>
        )}
        <table
          ref={paneRef}
          role="grid"
          aria-label={label}
          aria-rowcount={rowCount}
          aria-colcount={colCount}
          aria-activedescendant={activeBarId}
          aria-describedby={
            activeBarDescription !== undefined ? activeDescId : undefined
          }
          tabIndex={0}
          onKeyDown={keyPane}
          onFocus={handleFocus}
          onBlur={blurPane}
          onPointerDown={focusPane}
          data-timeline-pane=""
          className="peer relative isolate block h-(--timeline-height) w-full"
        >
          <tbody
            ref={bodyTrackRef}
            className="relative block h-full w-(--timeline-width) translate-x-(--timeline-x)"
          >
            <hoverBarContext.Provider value={renderLinks ? setHover : null}>
              {children}
            </hoverBarContext.Provider>
          </tbody>
        </table>
        {openedRef && (
          <div
            aria-hidden="true"
            ref={openedRef}
            data-timeline-opened=""
            className="pointer-events-none absolute top-0 left-0 h-(--row-h) w-0.5 translate-y-(--lane-y) bg-selected-foreground"
          />
        )}
        {linkLabel !== undefined && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 translate-x-(--timeline-x)"
          >
            {linkLabel}
          </div>
        )}
        <PaneFocusRing underHeader />
      </div>
    </div>
  )
}
