import { X } from '@aster/ui/icons'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import {
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { StatusDot } from './badge'
import { Button } from './controls'
import { hoverScrollContext } from './hover-guard'
import { chartFrame, markPaneFocus } from './pane-focus'
import { useScope } from './scope'
import { TabPanel } from './tabs'
import {
  ClusterItem,
  DetailLinks,
  DetailTypeBadge,
  TimelineCardPopup,
  cardContext,
  cardTrigger,
  isClusterPayload,
  keyboardClick,
  type FollowLink,
  type TimelineCardHandle,
  type TimelineCardPayload,
  type TimelineItemCardPayload,
} from './timeline-card'
import { laneHintContext } from './timeline-lanes'
import type { useTimelineFocus } from './timeline-pane'
import { ScheduleStrip, type ScheduleControls } from './timeline-schedule-strip'
import { TooltipPortal } from './tooltip'

function renderTooltipPayload({ payload }: { payload: unknown }) {
  return typeof payload === 'string' ? (
    <TooltipPortal content={payload} />
  ) : null
}

export function TimelineFrame({
  bulkProbe,
  scrollRef,
  headerProbeRef,
  tableHeaderProbeRef,
  rowProbeRef,
  groupProbeRef,
  barProbeRef,
  handleProbeRef,
  diamondProbeRef,
  gapProbeRef,
  padProbeRef,
  loadProbeRef,
  paneMinProbeRef,
  dividerProbeRef,
  laneHeaderProbeRef,
  laneSampleText,
  pane,
  card,
  todayAction,
  renderCardOwner,
  onFollowLink,
  toolbar,
  tabPanelValue,
  emptyText,
  bottomStrip,
  scheduling,
  fill = false,
  side = 'top',
  align = 'start',
  children,
}: {
  bulkProbe?: ReactNode
  fill?: boolean | undefined
  scrollRef: Ref<HTMLDivElement>
  headerProbeRef: Ref<HTMLDivElement>
  tableHeaderProbeRef: Ref<HTMLDivElement>
  rowProbeRef: Ref<HTMLDivElement>
  groupProbeRef: Ref<HTMLDivElement>
  handleProbeRef: Ref<HTMLDivElement>
  diamondProbeRef: Ref<HTMLDivElement>
  barProbeRef: Ref<HTMLDivElement>
  gapProbeRef: Ref<HTMLDivElement>
  padProbeRef: Ref<HTMLDivElement>
  loadProbeRef: Ref<HTMLDivElement>
  paneMinProbeRef: Ref<HTMLDivElement>
  dividerProbeRef: Ref<HTMLDivElement>
  laneHeaderProbeRef: Ref<HTMLDivElement>
  laneSampleText: string
  pane: ReturnType<typeof useTimelineFocus>
  card: TimelineCardHandle
  todayAction?: ReactNode
  onFollowLink: FollowLink
  renderCardOwner: (payload: TimelineItemCardPayload) => ReactNode
  toolbar?: ReactNode
  tabPanelValue?: string | undefined
  emptyText?: string | undefined
  bottomStrip?: ReactNode
  scheduling?: ScheduleControls | undefined
  side?: 'top' | 'bottom'
  align?: 'start' | 'center' | 'end'
  children: ReactNode
}) {
  const { host } = useScope()
  const [hintHandle] = useState(() => BaseTooltip.createHandle<string>())
  const frame = useRef<HTMLDivElement>(null)
  function enterCard() {
    markPaneFocus(frame.current, true)
  }
  function leaveCard() {
    markPaneFocus(frame.current, false)
  }
  const hasBar = todayAction !== undefined || toolbar !== undefined

  function renderCard({
    payload,
  }: {
    payload: TimelineCardPayload | undefined
  }) {
    const activePayload = card.override ?? payload
    function editDates(event: MouseEvent<HTMLButtonElement>) {
      if (activePayload?.kind === 'item')
        activePayload.onEditDates?.(keyboardClick(event))
    }
    if (activePayload === undefined) return null
    return (
      <BasePopover.Portal container={host}>
        <BasePopover.Positioner
          onFocusCapture={enterCard}
          onBlurCapture={leaveCard}
          side={side}
          align={align}
          sideOffset={6}
          className="z-popover"
        >
          <TimelineCardPopup
            interactive={card.interactive}
            paneNode={pane.node}
          >
            <div className="mb-2 flex items-start justify-between gap-2">
              <BasePopover.Title className="min-w-0 grow text-title-sm wrap-anywhere text-popover-foreground">
                {activePayload.title}
              </BasePopover.Title>
              <BasePopover.Close
                ref={card.closeRef}
                aria-label={activePayload.closeLabel}
                className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
              >
                <X size="sm" />
              </BasePopover.Close>
            </div>
            {isClusterPayload(activePayload) ? (
              <div className="grid gap-1">
                {activePayload.items.map((entry) => (
                  <ClusterItem
                    key={entry.id}
                    entry={entry}
                    onSelect={card.selectClusterItem}
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-1.5 text-caption">
                <div className="flex items-start justify-between gap-2">
                  <span className="shrink-0 text-muted-foreground">
                    {activePayload.typeFieldLabel}
                  </span>
                  <DetailTypeBadge hue={activePayload.typeHue}>
                    {activePayload.typeLabel}
                  </DetailTypeBadge>
                </div>
                {activePayload.nodeFieldLabel !== undefined &&
                  activePayload.nodeLabel !== undefined &&
                  activePayload.nodeHue !== undefined && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-muted-foreground">
                        {activePayload.nodeFieldLabel}
                      </span>
                      <span className="inline-flex min-w-0 items-center justify-end gap-1.5 text-end wrap-anywhere text-foreground">
                        <StatusDot hue={activePayload.nodeHue} />
                        <span>{activePayload.nodeLabel}</span>
                      </span>
                    </div>
                  )}
                {activePayload.colorFieldLabel !== undefined &&
                  activePayload.colorLabel !== undefined && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-muted-foreground">
                        {activePayload.colorFieldLabel}
                      </span>
                      <span className="inline-flex min-w-0 items-center justify-end gap-1.5 text-end wrap-anywhere text-foreground">
                        {activePayload.colorHue && (
                          <StatusDot hue={activePayload.colorHue} />
                        )}
                        <span>{activePayload.colorLabel}</span>
                      </span>
                    </div>
                  )}
                {activePayload.countFieldLabel !== undefined &&
                  activePayload.countValue !== undefined && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-muted-foreground">
                        {activePayload.countFieldLabel}
                      </span>
                      <span className="text-end wrap-anywhere text-foreground tabular-nums">
                        {activePayload.countValue}
                      </span>
                    </div>
                  )}
                {activePayload.filterFieldLabel !== undefined &&
                  activePayload.filterStateText !== undefined && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-muted-foreground">
                        {activePayload.filterFieldLabel}
                      </span>
                      <span className="text-end wrap-anywhere text-muted-foreground">
                        {activePayload.filterStateText}
                      </span>
                    </div>
                  )}
                <div className="flex items-start justify-between gap-2">
                  <span className="shrink-0 text-muted-foreground">
                    {activePayload.ownerLabel}
                  </span>
                  <span className="inline-flex min-w-0 items-start justify-end gap-1.5 text-end wrap-anywhere text-foreground">
                    {renderCardOwner(activePayload)}
                    <span>{activePayload.ownerName}</span>
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <span className="shrink-0 text-muted-foreground">
                    {activePayload.estimateLabel}
                  </span>
                  <span className="text-end wrap-anywhere text-foreground tabular-nums">
                    {activePayload.estimate}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-2">
                  <span className="shrink-0 text-muted-foreground">
                    {activePayload.scheduleLabel}
                  </span>
                  <span className="text-end wrap-anywhere text-foreground tabular-nums">
                    {activePayload.schedule}
                  </span>
                </div>
                {activePayload.criticalLabel !== undefined &&
                  activePayload.criticalText !== undefined && (
                    <div className="flex items-start justify-between gap-2">
                      <span className="shrink-0 text-muted-foreground">
                        {activePayload.criticalLabel}
                      </span>
                      <span className="text-end wrap-anywhere text-foreground">
                        {activePayload.criticalText}
                      </span>
                    </div>
                  )}
                {activePayload.editDatesLabel !== undefined &&
                  activePayload.onEditDates !== undefined && (
                    <Button onClick={editDates}>
                      {activePayload.editDatesLabel}
                    </Button>
                  )}
                {activePayload.links && (
                  <>
                    <DetailLinks
                      add={activePayload.linkActions?.predecessor}
                      menu={activePayload.linkActions?.menu}
                      label={activePayload.links.predecessorsLabel}
                      links={activePayload.links.predecessors}
                      empty={activePayload.links.emptyText}
                      onFollowLink={onFollowLink}
                    />
                    <DetailLinks
                      add={activePayload.linkActions?.successor}
                      menu={activePayload.linkActions?.menu}
                      label={activePayload.links.successorsLabel}
                      links={activePayload.links.successors}
                      empty={activePayload.links.emptyText}
                      onFollowLink={onFollowLink}
                    />
                  </>
                )}
              </div>
            )}
          </TimelineCardPopup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    )
  }

  function dismissHover() {
    card.dismissHover()
    if (hintHandle.isOpen) hintHandle.close()
  }

  const body = (
    <div
      data-chart-body=""
      className="relative flex min-w-0 flex-col"
      onPointerMove={card.onPointerMove}
      onScrollCapture={dismissHover}
    >
      <div
        ref={scrollRef}
        data-testid="timeline-scroll"
        data-timeline-scroll=""
        data-aster-scroll=""
        data-chart-height=""
        className="relative w-full overflow-x-hidden overflow-y-auto"
      >
        <hoverScrollContext.Provider value={card.scrolled}>
          <chartFrame.Provider value={{ frame, pane: pane.node }}>
            {children}
          </chartFrame.Provider>
        </hoverScrollContext.Provider>
      </div>
      {emptyText !== undefined && (
        <div className="pointer-events-none absolute top-1/2 left-0 z-sticky flex w-full -translate-y-1/2 justify-center">
          <span className="rounded-sm border border-border-subtle bg-card px-3 py-1.5 text-body text-muted-foreground">
            {emptyText}
          </span>
        </div>
      )}
      {bottomStrip}
      {scheduling && (
        <>
          <output className="sr-only">{scheduling.proposal?.statusText}</output>
          {scheduling.proposal && (
            <ScheduleStrip
              focusPane={pane.focus}
              controls={scheduling}
              proposal={scheduling.proposal}
              onFollowLink={onFollowLink}
              side={side}
            />
          )}
        </>
      )}
    </div>
  )

  return (
    <div
      ref={frame}
      data-chart-frame=""
      data-chart-fill={fill ? '' : undefined}
      className="relative flex min-w-0 flex-col overflow-hidden rounded-md border border-border bg-card text-body text-card-foreground"
    >
      <div className="sr-only" aria-hidden="true">
        {bulkProbe}
        <div ref={headerProbeRef} data-timeline-header="" />
        <div ref={tableHeaderProbeRef} data-grid-header="" />
        <div ref={rowProbeRef} className="h-(--row-h)" />
        <div ref={groupProbeRef} data-timeline-group="" />
        <div ref={handleProbeRef} className="h-4 w-2.5" />
        <div ref={diamondProbeRef} className="size-3" />
        <div ref={barProbeRef} data-timeline-bar-face="" />
        <div ref={gapProbeRef} data-timeline-probe="gap" />
        <div ref={padProbeRef} data-timeline-probe="pad" />
        <div ref={loadProbeRef} data-timeline-load="" />
        <div ref={paneMinProbeRef} data-timeline-probe="pane-min" />
        <div ref={dividerProbeRef} className="w-6" />
        <div
          ref={laneHeaderProbeRef}
          className="flex min-w-max items-start gap-2 border-b border-border-subtle px-3 py-1.5"
        >
          <span className="size-6 shrink-0" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-body font-medium whitespace-nowrap">
              {laneSampleText}
            </span>
            <span className="text-caption whitespace-nowrap tabular-nums">
              {laneSampleText}
            </span>
          </div>
        </div>
      </div>
      {hasBar && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-sunken px-3 py-1.5">
          {toolbar !== undefined && (
            <div className="flex flex-wrap items-center gap-2">{toolbar}</div>
          )}
          {todayAction !== undefined && (
            <div className="ml-auto flex items-center gap-2">{todayAction}</div>
          )}
        </div>
      )}
      <cardContext.Provider
        value={cardTrigger(card.handle, card.setPressed, card.clearOverride)}
      >
        <laneHintContext.Provider value={hintHandle}>
          {tabPanelValue !== undefined ? (
            <TabPanel value={tabPanelValue} focusable={false}>
              {body}
            </TabPanel>
          ) : (
            body
          )}
        </laneHintContext.Provider>
      </cardContext.Provider>
      <BaseTooltip.Root
        handle={hintHandle}
        onOpenChange={card.cancelStaleHover}
      >
        {renderTooltipPayload}
      </BaseTooltip.Root>
      <BasePopover.Root handle={card.handle} onOpenChange={card.onOpenChange}>
        {renderCard}
      </BasePopover.Root>
    </div>
  )
}

export function TimelineStripRow({
  widthRef,
  children,
}: {
  widthRef?: Ref<HTMLDivElement>
  children: ReactNode
}) {
  return (
    <div
      data-timeline-strip-row=""
      className="w-full border-t border-border-subtle bg-card"
    >
      <div
        ref={widthRef}
        data-timeline-strip=""
        className="flex w-(--bar-width) min-w-0 items-stretch"
      >
        {children}
      </div>
    </div>
  )
}

export function TimelineHorizontalStrip({
  stripRef,
  trackWidthRef,
  testId,
}: {
  stripRef: Ref<HTMLDivElement>
  trackWidthRef: Ref<HTMLDivElement>
  testId: string
}) {
  return (
    <div
      ref={stripRef}
      data-testid={testId}
      data-aster-scroll=""
      data-timeline-strip=""
      className="min-w-0 grow overflow-x-auto overflow-y-hidden"
    >
      <div
        ref={trackWidthRef}
        className="pointer-events-none h-px w-(--bar-width)"
      />
    </div>
  )
}

export function TimelineStripSpacer({
  widthRef,
}: {
  widthRef: Ref<HTMLDivElement>
}) {
  return <div ref={widthRef} className="w-(--bar-width) shrink-0" />
}

export function TimelineStripGroup({
  widthRef,
  children,
}: {
  widthRef: Ref<HTMLDivElement>
  children: ReactNode
}) {
  return (
    <div ref={widthRef} className="flex w-(--bar-width) shrink-0 items-stretch">
      {children}
    </div>
  )
}

export function TimelineStripDivider() {
  return <div className="w-6 shrink-0" />
}
