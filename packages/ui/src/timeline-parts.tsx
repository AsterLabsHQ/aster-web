import type { OptionHue, WorkItemType } from '@aster/tokens'
import { ChevronRight, CircleAlert, CircleHelp, Plus, X } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import {
  type ComponentRef,
  Fragment,
  createContext,
  useContext,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { cn } from './cn'
import { ActionTrigger, Button } from './controls'
import { position } from './edge-scroll'
import { Spinner } from './spinner'
import { CountBadge, StatusDot } from './badge'
import { hoverScrollContext, useHoverGuard } from './hover-guard'
import { useHorizontalPanBridge } from './pan-bridge'
import { PaneFocusRing } from './pane-focus-ring'
import { chartFrame, markPaneFocus } from './pane-focus'
import { useScope } from './scope'
import { TabPanel } from './tabs'
import { Tag } from './tag'
import { TooltipPortal } from './tooltip'
import { TypeIcon } from './type-icon'

type LinkTarget = { readonly row: number; readonly barId: string }
type CardLink = {
  readonly editable?: boolean | undefined
  readonly dependencyId: string
  readonly kind: string
  readonly title: string
  readonly relationText: string
  readonly violatedText?: string | undefined
  readonly target?: LinkTarget | undefined
}
type FollowLink = (target: LinkTarget, focusVisible: boolean) => void
function keyboardClick(event: MouseEvent<HTMLButtonElement>) {
  return event.detail === 0
}

export type TimelineItemCardPayload = {
  readonly kind: 'item'
  readonly title: string
  readonly typeFieldLabel: string
  readonly typeLabel: string
  readonly typeHue: OptionHue
  readonly nodeFieldLabel?: string | undefined
  readonly nodeLabel?: string | undefined
  readonly nodeHue?: OptionHue | undefined
  readonly countFieldLabel?: string | undefined
  readonly countValue?: string | undefined
  readonly filterFieldLabel?: string | undefined
  readonly filterStateText?: string | undefined
  readonly ownerLabel: string
  readonly ownerName: string
  readonly ownerId?: string | undefined
  readonly ownerSrc?: string | undefined
  readonly ownerAgent: boolean
  readonly estimateLabel: string
  readonly estimate: string
  readonly scheduleLabel: string
  readonly schedule: string
  readonly editDatesLabel?: string | undefined
  readonly onEditDates?: ((focusVisible: boolean) => void) | undefined
  readonly linkActions?:
    | {
        readonly predecessor: ReactNode
        readonly successor: ReactNode
        readonly menu: (id: string, kind: string) => ReactNode
      }
    | undefined
  readonly links:
    | {
        readonly predecessorsLabel: string
        readonly predecessors: readonly CardLink[]
        readonly successorsLabel: string
        readonly successors: readonly CardLink[]
        readonly emptyText: string
      }
    | undefined
  readonly criticalLabel?: string | undefined
  readonly criticalText?: string | undefined
  readonly closeLabel: string
}

export type TimelineClusterCardItem = {
  readonly id: string
  readonly title: string
  readonly schedule: string
  readonly type: WorkItemType | undefined
  readonly typeHue: OptionHue
  // Shows this card in place of the list. Without it `onSelect` leaves the list.
  readonly getDetail: (() => TimelineItemCardPayload) | undefined
  readonly onSelect: () => void
}

export type TimelineClusterCardPayload = {
  readonly kind: 'cluster'
  readonly title: string
  readonly closeLabel: string
  readonly items: readonly TimelineClusterCardItem[]
}

export type TimelineCardPayload =
  TimelineItemCardPayload | TimelineClusterCardPayload

export type TimelineBarTier =
  | 'full'
  | 'no-count'
  | 'tag-title'
  | 'icon-title'
  | 'title-only'
  | 'empty-bar'
  | 'mark-only'

export type TimelineLaneDisclosure = {
  readonly buttonLabel: string
  readonly name: string
  readonly statsSummary: string
  readonly closeLabel: string
}

export function useTimelineFocus() {
  const [node, setNode] = useState<HTMLTableElement | null>(null)
  function focus(focusVisible = true) {
    node?.focus({ preventScroll: true, focusVisible })
  }
  return { node, attach: setNode, focus }
}

export function useTimelineCard() {
  const [handle] = useState(() =>
    BasePopover.createHandle<TimelineCardPayload>(),
  )
  const [pressed, setPressed] = useState<HTMLElement>()
  const [interactive, setInteractive] = useState(false)
  const [override, setOverride] = useState<TimelineItemCardPayload>()
  const closeRef = useRef<HTMLButtonElement>(null)
  const {
    scrolled,
    dismissHover: markScroll,
    onPointerMove,
    cancelStaleHover,
  } = useHoverGuard()

  function open(triggerId: string, item?: TimelineItemCardPayload) {
    setOverride(item)
    setInteractive(true)
    if (handle.isOpen) {
      handle.open(triggerId)
      closeRef.current?.focus({ preventScroll: true })
    } else {
      handle.open(triggerId)
    }
  }

  function clearOverride() {
    setOverride(undefined)
  }

  function close() {
    setOverride(undefined)
    if (handle.isOpen) handle.close()
  }

  function closeWithoutRestore() {
    setInteractive(false)
    close()
  }

  function dismissHover() {
    markScroll()
    if (!interactive) close()
  }

  function selectClusterItem(item: TimelineClusterCardItem) {
    if (!item.getDetail) {
      item.onSelect()
      return
    }
    setInteractive(true)
    setOverride(item.getDetail())
    item.onSelect()
    closeRef.current?.focus({ preventScroll: true })
  }

  function onOpenChange(
    isOpen: boolean,
    details: BasePopover.Root.ChangeEventDetails,
  ) {
    if (
      isOpen &&
      details.reason === 'trigger-hover' &&
      pressed &&
      details.trigger === pressed
    ) {
      details.cancel()
      return
    }
    if (cancelStaleHover(isOpen, details)) return
    if (!isOpen) {
      setOverride(undefined)
      return
    }
    // Imperative handle.open() reports 'imperative-action'; preserve keyboard item overrides.
    if (details.reason !== 'imperative-action' && details.reason !== 'none')
      setOverride(undefined)
    if (details.reason === 'trigger-hover') setInteractive(false)
    else setInteractive(true)
  }

  return {
    handle,
    pressed,
    setPressed,
    interactive,
    override,
    closeRef,
    open,
    clearOverride,
    close,
    closeWithoutRestore,
    scrolled,
    dismissHover,
    onPointerMove,
    cancelStaleHover,
    selectClusterItem,
    onOpenChange,
  }
}

export type TimelineCardHandle = ReturnType<typeof useTimelineCard>

type CardTrigger = Pick<
  TimelineCardHandle,
  'handle' | 'setPressed' | 'clearOverride'
>

function cardTrigger(
  handle: CardTrigger['handle'],
  setPressed: CardTrigger['setPressed'],
  clearOverride: CardTrigger['clearOverride'],
): CardTrigger {
  return { handle, setPressed, clearOverride }
}
const cardContext = createContext<CardTrigger | null>(null)
const laneHintContext = createContext<ReturnType<
  typeof BaseTooltip.createHandle<string>
> | null>(null)

function iconSmSize() {
  return 'sm' as const
}

function resolveBarHue(dimmed: boolean, hue: OptionHue): OptionHue {
  return dimmed ? 'gray' : hue
}

function renderTooltipPayload({ payload }: { payload: unknown }) {
  return typeof payload === 'string' ? (
    <TooltipPortal content={payload} />
  ) : null
}

function isClusterPayload(
  payload: TimelineCardPayload,
): payload is TimelineClusterCardPayload {
  return payload.kind === 'cluster'
}

const detailTypeBadge = cva(
  'inline-flex min-w-0 items-center rounded-sm px-1.5 py-0.5 text-end text-caption font-medium wrap-anywhere',
  {
    variants: {
      hue: {
        gray: 'bg-option-gray-subtle text-option-gray-text',
        blue: 'bg-option-blue-subtle text-option-blue-text',
        green: 'bg-option-green-subtle text-option-green-text',
        orange: 'bg-option-orange-subtle text-option-orange-text',
        purple: 'bg-option-purple-subtle text-option-purple-text',
        teal: 'bg-option-teal-subtle text-option-teal-text',
        red: 'bg-option-red-subtle text-option-red-text',
        yellow: 'bg-option-yellow-subtle text-option-yellow-text',
      },
    },
  },
)

function DetailTypeBadge({
  hue,
  children,
}: {
  hue: OptionHue
  children: ReactNode
}) {
  return <span className={detailTypeBadge({ hue })}>{children}</span>
}

function ClusterItem({
  entry,
  onSelect,
}: {
  entry: TimelineClusterCardItem
  onSelect: (item: TimelineClusterCardItem) => void
}) {
  function selectEntry() {
    onSelect(entry)
  }
  return (
    <BaseButton
      type="button"
      onClick={selectEntry}
      className="flex w-full cursor-pointer items-start gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      {entry.type ? (
        <TypeIcon type={entry.type} size={iconSmSize()} />
      ) : (
        <span className="inline-flex size-4.5 shrink-0 items-center justify-center">
          <StatusDot hue={entry.typeHue} />
        </span>
      )}
      <span className="flex min-w-0 grow flex-col gap-0.5">
        <span className="text-body font-medium wrap-anywhere text-foreground">
          {entry.title}
        </span>
        <span className="text-caption wrap-anywhere text-muted-foreground tabular-nums">
          {entry.schedule}
        </span>
      </span>
    </BaseButton>
  )
}

function TimelineLinkRow({
  menu,
  title,
  target,
  children,
  onFollowLink,
}: {
  title: string
  menu?: ReactNode
  target: LinkTarget | undefined
  children: ReactNode
  onFollowLink: FollowLink
}) {
  function follow(event: MouseEvent<HTMLButtonElement>) {
    if (target) onFollowLink(target, keyboardClick(event))
  }
  const content = (
    <span className="flex min-w-0 grow flex-col gap-0.5">
      <span className="font-medium wrap-anywhere text-foreground">{title}</span>
      {children}
    </span>
  )
  return (
    <li className={cn(menu !== undefined && 'flex items-center gap-1')}>
      {target ? (
        <BaseButton
          type="button"
          onClick={follow}
          className="flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
        >
          {content}
          <span className="shrink-0 text-muted-foreground">
            <ChevronRight size="sm" />
          </span>
        </BaseButton>
      ) : (
        <div className="min-w-0 grow px-2 py-1.5">{content}</div>
      )}
      {menu}
    </li>
  )
}

function DetailLinks({
  add,
  menu,
  label,
  links,
  empty,
  onFollowLink,
}: {
  label: string
  add: ReactNode
  menu: ((id: string, kind: string) => ReactNode) | undefined
  links: readonly CardLink[]
  empty: string
  onFollowLink: FollowLink
}) {
  return (
    <div>
      <div
        className={cn(
          'flex justify-between gap-2',
          add !== undefined ? 'items-center' : 'items-start',
        )}
      >
        <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
          {label}
          {add}
        </span>
        {links.length === 0 && (
          <span className="text-end wrap-anywhere text-foreground">
            {empty}
          </span>
        )}
      </div>
      {links.length > 0 && (
        <ul aria-label={label} className="-mx-2">
          {links.map((link) => (
            <TimelineLinkRow
              key={link.dependencyId}
              menu={
                link.editable === true
                  ? menu?.(link.dependencyId, link.kind)
                  : undefined
              }
              title={link.title}
              target={link.target}
              onFollowLink={onFollowLink}
            >
              <span className="wrap-anywhere text-muted-foreground">
                {link.relationText}
              </span>
              {link.violatedText !== undefined && (
                <span className="inline-flex items-center gap-1 text-warning-text">
                  <CircleAlert size="xs" />
                  {link.violatedText}
                </span>
              )}
            </TimelineLinkRow>
          ))}
        </ul>
      )}
    </div>
  )
}

function TimelineCardPopup({
  interactive,
  paneNode,
  children,
}: {
  interactive: boolean
  paneNode: HTMLTableElement | null
  children: ReactNode
}) {
  return (
    <BasePopover.Popup
      initialFocus={interactive}
      finalFocus={interactive ? () => paneNode : false}
      className="max-h-(--available-height) w-70 max-w-(--available-width) origin-(--transform-origin) overflow-auto rounded-md bg-popover p-3 wrap-anywhere text-popover-foreground shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100"
    >
      {children}
    </BasePopover.Popup>
  )
}

function TimelineDisclosurePopup({
  children,
  restoreFocus = true,
}: {
  children: ReactNode
  restoreFocus?: boolean
}) {
  return (
    <BasePopover.Popup
      finalFocus={restoreFocus}
      className="max-h-(--available-height) w-70 max-w-(--available-width) origin-(--transform-origin) overflow-auto rounded-md bg-popover p-3 wrap-anywhere text-popover-foreground shadow-overlay transition-[opacity,scale] duration-base ease-enter data-ending-style:scale-98 data-ending-style:opacity-0 data-ending-style:duration-fast data-ending-style:ease-exit data-starting-style:scale-98 data-starting-style:opacity-0 motion-reduce:transition-opacity motion-reduce:duration-fast motion-reduce:data-ending-style:scale-100 motion-reduce:data-starting-style:scale-100"
    >
      {children}
    </BasePopover.Popup>
  )
}

type ScheduleEntry = {
  readonly barId: string
  readonly row?: number | undefined
  readonly title: string
  readonly fromText: string
  readonly toText: string
  readonly reasonText?: string | undefined
}

type ScheduleProposal = {
  readonly status: 'loading' | 'review' | 'applying' | 'failed'
  readonly statusText: string
  readonly bars: readonly ScheduleEntry[]
}

type ScheduleControls = {
  readonly labels: {
    readonly regionLabel: string
    readonly changesLabel: string
    readonly closeLabel: string
    readonly cancelLabel: string
    readonly applyLabel: string
  }
  readonly proposal?: ScheduleProposal | undefined
  readonly onCancel: () => void
  readonly onApply: () => void
}

function entryTarget({ row, barId }: ScheduleEntry) {
  return row === undefined ? undefined : { row, barId }
}

function scheduleActions(status: ScheduleProposal['status']) {
  const applying = status === 'applying'
  return {
    applying,
    busy: applying || status === 'loading',
    failed: status === 'failed',
  }
}

function ScheduleStrip({
  focusPane,
  controls,
  proposal,
  onFollowLink,
  side,
}: {
  focusPane: (focusVisible: boolean) => void
  controls: ScheduleControls
  proposal: ScheduleProposal
  onFollowLink: FollowLink
  side: 'top' | 'bottom'
}) {
  const { host } = useScope()
  const { labels } = controls
  const { status, statusText, bars } = proposal
  const { applying, busy, failed } = scheduleActions(status)
  const [list, setList] = useState({ open: false, restoreFocus: true })
  function toggle(open: boolean) {
    setList({ open, restoreFocus: true })
  }
  function follow(target: LinkTarget, focusVisible: boolean) {
    setList({ open: false, restoreFocus: false })
    onFollowLink(target, focusVisible)
  }
  function cancel(event: MouseEvent<HTMLButtonElement>) {
    focusPane(keyboardClick(event))
    controls.onCancel()
  }
  function apply(event: MouseEvent<HTMLButtonElement>) {
    focusPane(keyboardClick(event))
    controls.onApply()
  }
  function changesTrigger() {
    return { label: labels.changesLabel, disabled: busy }
  }
  return (
    <section
      aria-label={labels.regionLabel}
      className="flex flex-wrap items-center gap-2 border-t border-border bg-card px-3 py-2 text-body"
    >
      <div
        className={cn(
          'flex min-w-0 grow items-center gap-2 wrap-anywhere',
          failed && 'text-destructive-text',
        )}
      >
        {busy && (
          <span aria-hidden="true" className="inline-flex">
            <Spinner size="sm" label={statusText} />
          </span>
        )}
        {statusText}
      </div>
      {!failed && (
        <BasePopover.Root open={list.open} onOpenChange={toggle}>
          <ActionTrigger
            Trigger={BasePopover.Trigger}
            trigger={changesTrigger()}
          />
          <BasePopover.Portal container={host}>
            <BasePopover.Positioner
              side={side}
              align="end"
              sideOffset={6}
              className="z-popover"
            >
              <TimelineDisclosurePopup restoreFocus={list.restoreFocus}>
                <div className="mb-1.5 flex items-start justify-between gap-2">
                  <BasePopover.Title className="min-w-0 grow text-title-sm wrap-anywhere text-popover-foreground">
                    {labels.changesLabel}
                  </BasePopover.Title>
                  <BasePopover.Close
                    aria-label={labels.closeLabel}
                    className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                  >
                    <X size="sm" />
                  </BasePopover.Close>
                </div>
                <ul className="-mx-2 text-body">
                  {bars.map((bar) => (
                    <TimelineLinkRow
                      key={bar.barId}
                      title={bar.title}
                      target={entryTarget(bar)}
                      onFollowLink={follow}
                    >
                      <del className="text-caption text-muted-foreground tabular-nums">
                        {bar.fromText}
                      </del>
                      <ins className="text-caption text-foreground tabular-nums no-underline">
                        {bar.toText}
                      </ins>
                      {bar.reasonText !== undefined && (
                        <span className="text-caption text-muted-foreground">
                          {bar.reasonText}
                        </span>
                      )}
                    </TimelineLinkRow>
                  ))}
                </ul>
              </TimelineDisclosurePopup>
            </BasePopover.Positioner>
          </BasePopover.Portal>
        </BasePopover.Root>
      )}
      <Button disabled={applying} onClick={cancel}>
        {labels.cancelLabel}
      </Button>
      {!failed && (
        <Button variant="primary" disabled={busy} onClick={apply}>
          {labels.applyLabel}
        </Button>
      )}
    </section>
  )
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

export function TimelineLaneSidebar({
  headerLabel,
  activeLaneDisclosure,
  disclosureSide = 'bottom',
  disclosureAlign = 'end',
  canvasRef,
  children,
}: {
  headerLabel: string
  activeLaneDisclosure?: TimelineLaneDisclosure | undefined
  disclosureSide?: 'top' | 'bottom'
  disclosureAlign?: 'start' | 'center' | 'end'
  canvasRef: Ref<HTMLDivElement>
  children: ReactNode
}) {
  const { host } = useScope()
  return (
    <div className="flex min-h-full w-full min-w-0 flex-col overflow-x-clip overflow-y-visible bg-card">
      <div
        data-timeline-header=""
        className="sticky top-0 z-sticky flex shrink-0 items-center justify-between gap-1 border-b border-border-subtle bg-sunken px-3 text-caption font-medium text-muted-foreground"
      >
        <span className="min-w-0 truncate">{headerLabel}</span>
        {activeLaneDisclosure !== undefined && (
          <BasePopover.Root>
            <BasePopover.Trigger
              type="button"
              aria-label={activeLaneDisclosure.buttonLabel}
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
            >
              <CircleHelp size="sm" />
            </BasePopover.Trigger>
            <BasePopover.Portal container={host}>
              <BasePopover.Positioner
                side={disclosureSide}
                align={disclosureAlign}
                sideOffset={6}
                className="z-popover"
              >
                <TimelineDisclosurePopup>
                  <div className="mb-1.5 flex items-start justify-between gap-2">
                    <BasePopover.Title className="min-w-0 grow text-title-sm wrap-anywhere text-popover-foreground">
                      {activeLaneDisclosure.name}
                    </BasePopover.Title>
                    <BasePopover.Close
                      aria-label={activeLaneDisclosure.closeLabel}
                      className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
                    >
                      <X size="sm" />
                    </BasePopover.Close>
                  </div>
                  <p className="text-caption wrap-anywhere text-muted-foreground tabular-nums">
                    {activeLaneDisclosure.statsSummary}
                  </p>
                </TimelineDisclosurePopup>
              </BasePopover.Positioner>
            </BasePopover.Portal>
          </BasePopover.Root>
        )}
      </div>
      <div
        ref={canvasRef}
        className="relative h-(--timeline-height) w-full shrink-0"
      >
        {children}
      </div>
    </div>
  )
}

export function TimelineLaneHeaderRow({
  ref,
  index,
  active,
  busy,
  avatar,
  name,
  stats,
  statSeparator,
  statsSummary,
  skeleton,
}: {
  ref?: Ref<HTMLDivElement>
  index: number
  active: boolean
  busy: boolean
  avatar?: ReactNode
  name?: string | undefined
  stats?: readonly string[] | undefined
  statSeparator?: string | undefined
  statsSummary?: string | undefined
  skeleton?: ReactNode
}) {
  const hint = useContext(laneHintContext)
  const nameHintId = useId()
  const statsHintId = useId()
  const label = name ?? ''
  const fullStats = statsSummary ?? stats?.join(' ') ?? ''
  const statItems =
    stats !== undefined
      ? stats.map((stat, statIndex) => (
          <Fragment key={statIndex}>
            {statIndex > 0 && statSeparator !== undefined && (
              <span
                aria-hidden="true"
                data-lane-stat-separator=""
                className="shrink-0 text-faint-foreground"
              >
                {statSeparator}
              </span>
            )}
            <span className="shrink-0">{stat}</span>
          </Fragment>
        ))
      : null
  return (
    <div
      ref={ref}
      data-index={index}
      data-lane-header=""
      data-active={active ? '' : undefined}
      aria-busy={busy}
      className="absolute top-0 left-0 flex h-(--lane-height) w-full translate-y-(--lane-y) items-start gap-2 overflow-hidden border-b border-border-subtle bg-card px-3 py-1.5 hover:bg-table-row-hover"
    >
      {busy || name === undefined ? (
        <>
          {avatar}
          <div className="flex min-w-0 grow flex-col gap-1">{skeleton}</div>
        </>
      ) : (
        <>
          {avatar}
          <div className="flex min-w-0 grow flex-col gap-0.5 overflow-hidden">
            {hint !== null ? (
              <BaseTooltip.Trigger
                handle={hint}
                id={nameHintId}
                payload={label}
                tabIndex={-1}
                type="button"
                closeOnClick={false}
                className="flex min-w-0 items-center text-left"
              >
                <span className="truncate text-body font-medium text-foreground">
                  {name}
                </span>
              </BaseTooltip.Trigger>
            ) : (
              <span className="truncate text-body font-medium text-foreground">
                {name}
              </span>
            )}
            {stats !== undefined && stats.length > 0 && (
              <>
                {hint !== null ? (
                  <BaseTooltip.Trigger
                    handle={hint}
                    id={statsHintId}
                    payload={fullStats}
                    tabIndex={-1}
                    type="button"
                    closeOnClick={false}
                    className="flex min-w-0 items-center overflow-hidden text-left"
                  >
                    <span
                      data-lane-stats=""
                      className="flex min-w-0 items-center gap-1.5 overflow-hidden text-caption whitespace-nowrap text-muted-foreground tabular-nums"
                    >
                      {statItems}
                    </span>
                  </BaseTooltip.Trigger>
                ) : (
                  <div
                    data-lane-stats=""
                    className="flex min-w-0 items-center gap-1.5 overflow-hidden text-caption whitespace-nowrap text-muted-foreground tabular-nums"
                  >
                    {statItems}
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

const hoverBarContext = createContext<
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
        className="relative h-(--timeline-height) w-full shrink-0 overflow-x-clip"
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
          className="peer relative isolate block h-full w-full"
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

const upperTick = cva(
  'absolute top-0 left-0 flex h-full w-(--bar-width) translate-x-(--bar-x) items-center overflow-hidden font-medium text-foreground',
  {
    variants: {
      divider: {
        true: 'border-r border-border-subtle',
        false: '',
      },
    },
  },
)

export function TimelineUpperTick({
  ref,
  label,
  divider = true,
}: {
  ref?: Ref<HTMLDivElement>
  label: string
  divider?: boolean
}) {
  return (
    <div ref={ref} className={upperTick({ divider })}>
      <span className="min-w-0 truncate px-2 tabular-nums">{label}</span>
    </div>
  )
}

const lowerTick = cva(
  'absolute top-0 left-0 flex h-full w-(--bar-width) translate-x-(--bar-x) items-center justify-center overflow-hidden text-center',
  {
    variants: {
      today: {
        true: 'bg-selected font-medium text-selected-foreground',
        false: 'text-muted-foreground',
      },
      nonWorking: {
        true: '',
        false: '',
      },
      divider: {
        true: 'border-r border-border-subtle',
        false: '',
      },
    },
    compoundVariants: [
      {
        today: false,
        nonWorking: true,
        className: 'bg-timeline-nonworking',
      },
    ],
  },
)

export function TimelineLowerTick({
  ref,
  label,
  today,
  nonWorking,
  divider = true,
}: {
  ref?: Ref<HTMLDivElement>
  label: string
  today: boolean
  nonWorking: boolean
  divider?: boolean
}) {
  return (
    <div
      ref={ref}
      data-today={today ? '' : undefined}
      data-nonworking={nonWorking ? '' : undefined}
      className={lowerTick({ today, nonWorking, divider })}
    >
      <span className="min-w-0 truncate px-1 tabular-nums">{label}</span>
    </div>
  )
}

export function TimelineNonWorkingColumn({
  ref,
}: {
  ref?: Ref<HTMLDivElement>
}) {
  return (
    <div
      ref={ref}
      data-nonworking-column=""
      className="absolute inset-y-0 left-0 w-(--bar-width) translate-x-(--bar-x) bg-timeline-nonworking"
    />
  )
}

export function TimelineGridColumn({ ref }: { ref?: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      className="absolute inset-y-0 left-0 w-(--bar-width) translate-x-(--bar-x) border-r border-border-subtle"
    />
  )
}

const timelineRow = cva(
  'absolute top-0 left-0 block w-full translate-y-(--lane-y) border-b',
  {
    variants: {
      size: {
        item: 'h-(--row-h)',
        group: '',
        lane: 'h-(--lane-height)',
      },
      layer: {
        surface: 'border-border-subtle',
        content: 'border-transparent has-data-schedule-draft:z-sticky',
      },
    },
    compoundVariants: [
      { layer: 'surface', size: 'group', className: 'bg-sunken' },
    ],
  },
)

type RowSize = 'item' | 'group' | 'lane'
export function TimelineRowSurface({
  opened = false,
  ref,
  index,
  size,
  active,
}: {
  opened?: boolean | undefined
  ref: Ref<HTMLDivElement>
  index: number
  size: RowSize
  active: boolean
}) {
  return (
    <div
      ref={ref}
      data-timeline-surface={index}
      data-opened={opened ? '' : undefined}
      data-timeline-group={size === 'group' ? '' : undefined}
      data-active={active ? '' : undefined}
      className={timelineRow({ size, layer: 'surface' })}
    />
  )
}

export function TimelineRowPart({
  opened = false,
  ref,
  index,
  label,
  size,
  active,
  busy,
  children,
}: {
  opened?: boolean | undefined
  ref?: Ref<HTMLTableRowElement>
  index: number
  label?: string | undefined
  size: RowSize
  active: boolean
  busy: boolean
  children: ReactNode
}) {
  const group = size === 'group'
  return (
    <tr
      ref={ref}
      data-index={index}
      data-timeline-row=""
      aria-current={opened || undefined}
      data-timeline-group={group ? '' : undefined}
      data-active={active ? '' : undefined}
      aria-rowindex={index + 1}
      aria-label={label}
      aria-busy={busy}
      className={timelineRow({ size, layer: 'content' })}
    >
      {children}
    </tr>
  )
}

export function TimelineRowPlaceholder({ children }: { children?: ReactNode }) {
  return (
    <td aria-colindex={1} className="flex h-full items-center px-3">
      {children !== undefined ? (
        <div className="w-70">{children}</div>
      ) : (
        <span />
      )}
    </td>
  )
}

const barEdge = cva('shrink-0 self-stretch border-l-3', {
  variants: {
    type: {
      home: 'border-type-home',
      requirement: 'border-type-requirement',
      defect: 'border-type-defect',
      task: 'border-type-task',
      iteration: 'border-type-iteration',
      version: 'border-type-version',
      topic: 'border-type-topic',
      chart: 'border-type-chart',
    },
  },
})

const edgeHue = cva('shrink-0 self-stretch border-l-3', {
  variants: {
    typeHue: {
      gray: 'border-option-gray',
      blue: 'border-option-blue',
      green: 'border-option-green',
      orange: 'border-option-orange',
      purple: 'border-option-purple',
      teal: 'border-option-teal',
      red: 'border-option-red',
      yellow: 'border-option-yellow',
    },
  },
})

const markFill = cva('', {
  variants: {
    type: {
      home: 'bg-type-home',
      requirement: 'bg-type-requirement',
      defect: 'bg-type-defect',
      task: 'bg-type-task',
      iteration: 'bg-type-iteration',
      version: 'bg-type-version',
      topic: 'bg-type-topic',
      chart: 'bg-type-chart',
    },
  },
})

const barCell = cva(
  'absolute top-0 left-0 w-(--bar-width) translate-x-(--bar-x) translate-y-(--lane-y)',
  {
    variants: {
      old: { true: 'flex items-center justify-center', false: 'block' },
      linking: { true: 'group', false: '' },
      pointerPassthrough: {
        true: 'pointer-events-none',
        false: '',
      },
    },
    defaultVariants: { old: false },
  },
)

const barTrigger = cva('relative flex w-full items-center text-left', {
  variants: {
    surface: {
      mark: 'group rounded-sm bg-transparent',
      proposed:
        'overflow-hidden rounded-xs border border-primary bg-selected text-foreground',
      bar: 'rounded-xs border border-border bg-timeline-bar text-foreground hover:bg-accent hover:shadow-raised',
      dimmed:
        'rounded-xs border border-border-subtle bg-sunken text-muted-foreground hover:bg-accent hover:shadow-raised',
    },
    pointer: {
      cluster: 'pointer-events-none',
      normal: 'cursor-pointer',
      move: 'group cursor-grab select-none',
      drag: 'cursor-grabbing select-none',
    },
  },
  compoundVariants: [
    {
      surface: ['bar', 'dimmed'],
      pointer: ['normal', 'cluster'],
      className: 'overflow-hidden',
    },
  ],
})

// The color of the status instead of the neutral surface.
const barFill = cva(
  'relative flex w-full items-center rounded-xs border border-border text-left hover:shadow-raised',
  {
    variants: {
      pointer: {
        cluster: 'pointer-events-none overflow-hidden',
        normal: 'cursor-pointer overflow-hidden',
        move: 'group cursor-grab select-none',
        drag: 'cursor-grabbing select-none',
      },
      fill: {
        gray: 'bg-option-gray-subtle text-option-gray-text',
        blue: 'bg-option-blue-subtle text-option-blue-text',
        green: 'bg-option-green-subtle text-option-green-text',
        orange: 'bg-option-orange-subtle text-option-orange-text',
        purple: 'bg-option-purple-subtle text-option-purple-text',
        teal: 'bg-option-teal-subtle text-option-teal-text',
        red: 'bg-option-red-subtle text-option-red-text',
        yellow: 'bg-option-yellow-subtle text-option-yellow-text',
      },
    },
  },
)
const markHue = cva('', {
  variants: {
    markColor: {
      gray: 'bg-option-gray',
      blue: 'bg-option-blue',
      green: 'bg-option-green',
      orange: 'bg-option-orange',
      purple: 'bg-option-purple',
      teal: 'bg-option-teal',
      red: 'bg-option-red',
      yellow: 'bg-option-yellow',
    },
  },
})

const barTitle = cva('min-w-12 grow truncate text-caption', {
  variants: {
    dimmed: {
      true: 'font-normal text-muted-foreground',
      false: 'font-medium text-foreground',
    },
  },
})

export type TimelineClusterOverlay = {
  readonly triggerId: string
  readonly widthRef: Ref<HTMLButtonElement>
  readonly payload: TimelineClusterCardPayload
  readonly accessibleName: string
}

type BarSchedule = {
  start: boolean
  end: boolean
  press: (
    part: 'start' | 'end' | 'bar',
    id: number,
    x: number,
    y: number,
  ) => void
  movePointer: (
    type: 'move' | 'drop',
    id: number,
    x: number,
    y: number,
  ) => boolean | undefined
  cancel: (id: number) => void
}

export function TimelineOldBar({
  ref,
  milestone,
}: {
  ref: Ref<ComponentRef<'td'>>
  milestone: boolean
}) {
  return (
    <td
      ref={ref}
      data-schedule-old=""
      aria-hidden="true"
      className={cn(
        barCell({ pointerPassthrough: true, old: true }),
        !milestone && 'rounded-xs border border-dashed border-border-strong',
      )}
    >
      {milestone && (
        <span className="block size-3 shrink-0 rotate-45 border border-dashed border-border-strong" />
      )}
    </td>
  )
}

const draftText = cva(
  'pointer-events-none absolute translate-x-(--label-x) rounded-xs bg-tooltip px-2 py-1 text-caption whitespace-nowrap text-tooltip-foreground',
  {
    variants: {
      above: { true: 'bottom-full mb-1', false: 'top-full mt-1' },
      right: { true: 'right-0', false: 'left-0' },
    },
  },
)

// The dates beside a bar that a person moves or draws.
function DraftDates({
  ref,
  above,
  right,
  children,
}: {
  readonly ref: Ref<HTMLSpanElement> | undefined
  readonly above: boolean
  readonly right: boolean
  readonly children: string
}) {
  return (
    <span ref={ref} className={draftText({ above, right })}>
      {children}
    </span>
  )
}

function placeOf(event: MouseEvent<HTMLElement>) {
  return position(event.currentTarget, event.clientX, event.clientY).x
}

type EmptyGhost = {
  readonly ref: Ref<HTMLSpanElement>
  // The picker of the dates stands at it.
  readonly anchorRef: Ref<HTMLSpanElement> | undefined
  readonly draft:
    | {
        readonly label: string
        readonly above: boolean
        readonly right: boolean
        readonly ref: Ref<HTMLSpanElement>
      }
    | undefined
}

// The row of an item without dates. The place of a first bar follows the pointer. A drag
// draws the bar, and a press asks for its dates.
export function TimelineEmptyPart({
  id,
  accessibleName,
  active,
  enabled,
  ghost,
  onPoint,
  onPress,
  onOpen,
  movePointer,
  onCancel,
}: {
  readonly id: string
  readonly accessibleName: string
  readonly active: boolean
  readonly enabled: boolean
  readonly ghost: EmptyGhost | undefined
  // From the start of the row. Without a place the pointer has left.
  readonly onPoint: (at: number | undefined) => void
  readonly onPress: (at: number, id: number, x: number, y: number) => void
  // Without a place for a click that no pointer made.
  readonly onOpen: (at: number | undefined) => void
  readonly movePointer: BarSchedule['movePointer']
  readonly onCancel: (id: number) => void
}) {
  const [drawn, setDrawn] = useState(false)
  function press(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    // This press ends what is open. Its click must not start something new, and the
    // chart takes the focus as from any other place.
    setDrawn(!enabled)
    if (!enabled) return
    event.stopPropagation()
    // A finger scrolls. Its tap still opens the picker.
    if (!event.isPrimary || event.pointerType === 'touch') return
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true, focusVisible: false })
    event.currentTarget.setPointerCapture(event.pointerId)
    onPress(placeOf(event), event.pointerId, event.clientX, event.clientY)
  }
  function move(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'touch') return
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
      onPoint(placeOf(event))
      return
    }
    const { pointerId, clientX, clientY } = event
    if (movePointer('move', pointerId, clientX, clientY) === true)
      setDrawn(true)
  }
  function drop(event: PointerEvent<HTMLElement>) {
    const { pointerId, clientX, clientY } = event
    if (!event.currentTarget.hasPointerCapture(pointerId)) return
    if (movePointer('drop', pointerId, clientX, clientY) === true)
      setDrawn(true)
    event.currentTarget.releasePointerCapture(pointerId)
  }
  function leave() {
    onPoint(undefined)
  }
  function cancel(event: PointerEvent<HTMLElement>) {
    onCancel(event.pointerId)
  }
  function click(event: MouseEvent<HTMLElement>) {
    if (!enabled) return
    if (event.detail === 0) onOpen(undefined)
    else if (!drawn) onOpen(placeOf(event))
  }
  const draft = ghost?.draft
  return (
    <td
      id={id}
      aria-colindex={1}
      data-active={active ? '' : undefined}
      data-timeline-empty=""
      className="absolute inset-0"
    >
      <BaseButton
        type="button"
        tabIndex={-1}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerLeave={leave}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        onClick={click}
        className={cn(
          'absolute inset-0 select-none',
          enabled && 'cursor-crosshair',
        )}
      >
        <span className="sr-only">{accessibleName}</span>
      </BaseButton>
      {ghost && (
        <span
          ref={ghost.ref}
          aria-hidden="true"
          data-timeline-ghost=""
          data-schedule-draft={draft ? '' : undefined}
          className="pointer-events-none absolute top-0 left-0 block w-(--bar-width) translate-x-(--bar-x) translate-y-(--lane-y)"
        >
          <span
            ref={ghost.anchorRef}
            data-timeline-ghost-face=""
            className={cn(
              'flex items-center justify-center rounded-xs border border-primary bg-selected text-primary',
              !draft && 'border-dashed',
            )}
          >
            {!draft && <Plus size="sm" />}
          </span>
          {draft && (
            <DraftDates ref={draft.ref} above={draft.above} right={draft.right}>
              {draft.label}
            </DraftDates>
          )}
        </span>
      )}
    </td>
  )
}

type HandleActions = {
  move: (id: number, x: number, y: number) => void
  drop: (id: number, x: number, y: number) => void
  cancel: (id: number) => void
}
type LinkRole = 'source' | 'target' | 'blocked'
type StartLink = (id: number, x: number, y: number) => void
function LinkHandle({
  actions,
  start,
  role,
  ref,
}: {
  actions: HandleActions
  start: StartLink
  role: LinkRole | undefined
  ref: Ref<HTMLSpanElement>
}) {
  function press(event: PointerEvent<HTMLElement>) {
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      (event.pointerType !== 'mouse' && event.pointerType !== 'pen')
    )
      return
    event.stopPropagation()
    event.preventDefault()
    event.currentTarget.focus({ preventScroll: true, focusVisible: false })
    event.currentTarget.setPointerCapture(event.pointerId)
    start(event.pointerId, event.clientX, event.clientY)
  }
  function move(event: PointerEvent<HTMLElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    event.stopPropagation()
    actions.move(event.pointerId, event.clientX, event.clientY)
  }
  function drop(event: PointerEvent<HTMLElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    actions.drop(event.pointerId, event.clientX, event.clientY)
    event.currentTarget.releasePointerCapture(event.pointerId)
  }
  function cancel(event: PointerEvent<HTMLElement>) {
    actions.cancel(event.pointerId)
  }
  const held = role === 'source' || role === 'blocked'
  return (
    <span
      aria-hidden="true"
      ref={ref}
      className="absolute inset-y-0 left-0 flex translate-x-(--bar-x) items-center"
    >
      <BaseButton
        type="button"
        tabIndex={-1}
        data-link-handle=""
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={drop}
        onPointerCancel={cancel}
        onLostPointerCapture={cancel}
        className={cn(
          'flex size-4 items-center justify-end rounded-sm pr-0.5 select-none',
          !held && 'opacity-0 group-hover:opacity-100',
          role === 'blocked' ? 'cursor-not-allowed' : 'cursor-crosshair',
        )}
      >
        <span className="pointer-events-none size-2 rounded-full border-2 border-primary bg-card ring-1 ring-card" />
      </BaseButton>
    </span>
  )
}
export function TimelineBarPart({
  linkHandle,
  linkStart,
  linkRole,
  linkRef,
  anchorRef,
  schedule,
  draftLabel,
  draftAbove,
  draftRight,
  labelRef,
  motionScope,
  proposalPosition,
  ref,
  paintRef,
  id,
  triggerId,
  colIndex,
  accessibleName,
  describedById,
  title,
  type,
  typeLabel,
  typeHue,
  nodeLabel,
  nodeHue,
  fill,
  trailingCount,
  formatCount,
  tier,
  milestone,
  dimmed,
  active,
  clustered = false,
  critical = false,
  barId,
  clusterOverlay,
  detail,
  onActivate,
  onOpen,
}: {
  linkHandle?: HandleActions | undefined
  linkStart?: StartLink
  linkRole?: LinkRole | undefined
  linkRef?: Ref<HTMLSpanElement>
  anchorRef?: Ref<HTMLButtonElement> | undefined
  schedule?: BarSchedule | undefined
  draftLabel?: string | undefined
  draftAbove?: boolean
  draftRight?: boolean
  labelRef?: Ref<HTMLSpanElement> | undefined
  motionScope?: string | undefined
  proposalPosition?: string | undefined
  ref?: Ref<ComponentRef<'td'>>
  paintRef?: Ref<HTMLSpanElement> | undefined
  id: string
  triggerId: string
  colIndex: number
  accessibleName: string
  describedById?: string | undefined
  title: string
  type: WorkItemType | undefined
  typeLabel: string
  typeHue: OptionHue
  nodeLabel?: string | undefined
  nodeHue?: OptionHue | undefined
  // Fills the bar with this color.
  fill?: OptionHue | undefined
  trailingCount?: number | undefined
  formatCount: (count: number, capped: boolean) => string
  tier: TimelineBarTier
  milestone: boolean
  dimmed: boolean
  active: boolean
  critical?: boolean | undefined
  barId?: string
  clustered?: boolean
  clusterOverlay?: TimelineClusterOverlay | undefined
  detail?: TimelineCardPayload | undefined
  onActivate: () => void
  // Opens the item itself. The card then shows on hover only.
  onOpen?: (() => void) | undefined
}) {
  const card = useContext(cardContext)
  if (!card) throw Error('TIMELINE_CARD_CONTEXT')

  const highlight = useContext(hoverBarContext)

  const start = useRef<HTMLSpanElement>(null)
  const end = useRef<HTMLSpanElement>(null)
  const [blocked, setBlocked] = useState(false)
  const dragging = draftLabel !== undefined
  const proposed = proposalPosition !== undefined
  const [motion, setMotion] = useState({
    proposalPosition,
    motionScope,
    animate: false,
  })
  if (
    proposalPosition !== motion.proposalPosition ||
    motionScope !== motion.motionScope ||
    (dragging && motion.animate)
  ) {
    setMotion({
      proposalPosition,
      motionScope,
      animate:
        !dragging &&
        motionScope === motion.motionScope &&
        proposalPosition !== motion.proposalPosition,
    })
  }
  const animate = motion.animate
  const markColor = fill ?? typeHue
  function click(
    event: Parameters<NonNullable<BasePopover.Trigger.Props['onClick']>>[0],
  ) {
    if (blocked || dragging) {
      event.preventBaseUIHandler()
      return
    }
    if (!onOpen) return
    event.preventBaseUIHandler()
    // Resting on the pressed bar must not lay the card over the opened item.
    card?.setPressed(event.currentTarget)
    onOpen()
  }
  function move(event: PointerEvent<HTMLElement>) {
    if (!blocked && !dragging && event.buttons === 0) {
      const target = event.currentTarget
      card?.setPressed((pressed) => (pressed === target ? undefined : pressed))
    }
    if (
      event.currentTarget.hasPointerCapture(event.pointerId) &&
      schedule?.movePointer(
        'move',
        event.pointerId,
        event.clientX,
        event.clientY,
      ) === true
    )
      setBlocked(true)
  }
  function drop(event: PointerEvent<HTMLElement>) {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    if (
      schedule?.movePointer(
        'drop',
        event.pointerId,
        event.clientX,
        event.clientY,
      ) === true
    )
      setBlocked(true)
    event.currentTarget.releasePointerCapture(event.pointerId)
  }
  function cancel(event: PointerEvent<HTMLElement>) {
    schedule?.cancel(event.pointerId)
  }
  function enterBar(event: PointerEvent<HTMLElement>) {
    if (event.movementX !== 0 || event.movementY !== 0) highlight?.(barId)
  }
  function leaveBar() {
    setBlocked(false)
    highlight?.(undefined)
  }
  const outline = critical && 'inset-ring-2 inset-ring-timeline-critical'
  function activateBar(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    event.stopPropagation()
    card?.clearOverride()

    if (
      schedule &&
      event.isPrimary &&
      (event.pointerType === 'mouse' || event.pointerType === 'pen')
    ) {
      event.preventDefault()
      // Refocusing an already focused pane can keep its keyboard outline.
      event.currentTarget.focus({ preventScroll: true, focusVisible: false })
      card?.setPressed(event.currentTarget)
      const part =
        event.target === start.current
          ? 'start'
          : event.target === end.current
            ? 'end'
            : 'bar'
      event.currentTarget.setPointerCapture(event.pointerId)
      schedule.press(part, event.pointerId, event.clientX, event.clientY)
    }
    setBlocked(false)
    onActivate()
  }

  function activateCluster(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return
    event.stopPropagation()
    card?.clearOverride()
  }

  const surface =
    milestone || tier === 'mark-only'
      ? 'mark'
      : proposed
        ? 'proposed'
        : dimmed
          ? 'dimmed'
          : 'bar'
  const pointer = clustered
    ? 'cluster'
    : dragging
      ? 'drag'
      : schedule
        ? 'move'
        : 'normal'
  const linking = linkHandle !== undefined
  const outlined = active || linkRole === 'target'
  const pointerPassthrough = clustered && clusterOverlay === undefined

  return (
    <td
      ref={ref}
      id={id}
      aria-colindex={colIndex}
      aria-describedby={describedById}
      data-timeline-bar=""
      onPointerMove={enterBar}
      onPointerLeave={leaveBar}
      data-active={active ? '' : undefined}
      data-milestone={milestone ? '' : undefined}
      data-dimmed={dimmed ? '' : undefined}
      data-clustered={clustered ? '' : undefined}
      data-tier={milestone ? 'milestone' : tier}
      className={cn(
        barCell({ pointerPassthrough, linking }),
        animate &&
          'motion-safe:transition-[translate,width] motion-safe:duration-base motion-safe:ease-enter',
      )}
    >
      <BasePopover.Trigger
        handle={card.handle}
        id={triggerId}
        payload={clustered ? undefined : detail}
        ref={anchorRef}
        openOnHover={
          !clustered && !blocked && !dragging && linkRole === undefined
        }
        onClick={click}
        onPointerMove={move}
        onPointerUp={drop}
        onLostPointerCapture={cancel}
        onPointerCancel={cancel}
        delay={250}
        closeDelay={100}
        tabIndex={-1}
        type="button"
        aria-describedby={describedById}
        data-timeline-bar-face=""
        data-schedule-draft={dragging ? '' : undefined}
        data-proposed={proposed ? '' : undefined}
        data-critical={critical ? '' : undefined}
        data-active={outlined ? '' : undefined}
        data-link-target={linkRole === 'target' ? '' : undefined}
        onPointerDown={clustered ? undefined : activateBar}
        className={cn(
          surface === 'bar' && fill
            ? barFill({ fill, pointer })
            : barTrigger({ surface, pointer }),
          tier !== 'mark-only' && !milestone && !outlined && outline,
        )}
      >
        <span className="sr-only">{accessibleName}</span>
        {critical && outlined && !milestone && tier !== 'mark-only' && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-px rounded-xs inset-ring-2 inset-ring-timeline-critical"
          />
        )}
        {milestone ? (
          <span
            ref={paintRef}
            aria-hidden="true"
            data-timeline-diamond=""
            className="pointer-events-none absolute inset-y-0 left-0 flex w-(--bar-width) translate-x-(--bar-x) items-center justify-center"
          >
            <span className="inline-flex shrink-0 rotate-45">
              {proposed ? (
                <span
                  className={cn(
                    'block size-3 shrink-0 border border-primary bg-selected',
                    outline,
                  )}
                />
              ) : dimmed ? (
                <span
                  className={cn(
                    'block size-3 shrink-0 border border-border-strong bg-sunken group-hover:border-foreground',
                    outline,
                  )}
                />
              ) : (
                <span
                  className={cn(
                    'block size-3 shrink-0 border border-border-strong group-hover:border-foreground',
                    type && !fill ? markFill({ type }) : markHue({ markColor }),
                    outline,
                  )}
                />
              )}
            </span>
          </span>
        ) : tier === 'mark-only' ? (
          proposed ? (
            <span
              ref={paintRef}
              aria-hidden="true"
              data-timeline-mark=""
              className={cn(
                'pointer-events-none absolute inset-y-1 left-0 block w-(--bar-width) translate-x-(--bar-x) rounded-xs bg-selected ring ring-primary',
                outline,
              )}
            />
          ) : dimmed ? (
            <span
              ref={paintRef}
              aria-hidden="true"
              data-timeline-mark=""
              className={cn(
                'pointer-events-none absolute inset-y-1 left-0 block w-(--bar-width) translate-x-(--bar-x) rounded-xs bg-sunken ring ring-border-strong group-hover:ring-foreground',
                outline,
              )}
            />
          ) : (
            <span
              ref={paintRef}
              aria-hidden="true"
              data-timeline-mark=""
              className={cn(
                'pointer-events-none absolute inset-y-1 left-0 block w-(--bar-width) translate-x-(--bar-x) rounded-xs ring ring-border-strong group-hover:ring-foreground',
                type && !fill ? markFill({ type }) : markHue({ markColor }),
                outline,
              )}
            />
          )
        ) : (
          <span
            aria-hidden="true"
            className={cn(
              'flex h-full min-w-0 grow items-center',
              schedule && 'overflow-hidden rounded-xs',
            )}
          >
            {proposed ? (
              <span className="shrink-0 self-stretch border-l-3 border-primary" />
            ) : dimmed ? (
              <span className="shrink-0 self-stretch border-l-3 border-border-strong" />
            ) : (
              <span
                className={type ? barEdge({ type }) : edgeHue({ typeHue })}
              />
            )}
            {tier !== 'empty-bar' && (
              <span className="flex min-w-0 grow items-center gap-1.5 px-1.5">
                {(tier === 'full' ||
                  tier === 'no-count' ||
                  tier === 'tag-title') && (
                  <span className="inline-flex max-w-24 shrink-0 overflow-hidden">
                    <Tag hue={resolveBarHue(dimmed, typeHue)}>{typeLabel}</Tag>
                  </span>
                )}
                {tier === 'icon-title' && type && (
                  <span className="inline-flex shrink-0">
                    <TypeIcon type={type} size={iconSmSize()} />
                  </span>
                )}
                <span className={barTitle({ dimmed })}>{title}</span>
                {(tier === 'full' || tier === 'no-count') &&
                  nodeLabel !== undefined &&
                  nodeHue !== undefined && (
                    <span
                      className={cn(
                        'inline-flex max-w-24 min-w-0 shrink-0 items-center gap-1 overflow-hidden text-caption',
                        (dimmed || !fill) && 'text-muted-foreground',
                      )}
                    >
                      <StatusDot hue={resolveBarHue(dimmed, nodeHue)} />
                      <span className="min-w-0 truncate">{nodeLabel}</span>
                    </span>
                  )}
                {tier === 'full' && trailingCount !== undefined && (
                  <CountBadge count={trailingCount} format={formatCount} />
                )}
              </span>
            )}
          </span>
        )}

        {schedule?.start === true && (
          <span
            ref={start}
            data-schedule-part="start"
            aria-hidden="true"
            className="absolute -inset-y-px -left-px flex w-2 cursor-col-resize items-center justify-center opacity-0 group-hover:opacity-100"
          >
            <span className="pointer-events-none absolute right-px h-3 w-0.5 rounded-full bg-muted-foreground" />
          </span>
        )}
        {schedule?.end === true && (
          <span
            ref={end}
            data-schedule-part="end"
            aria-hidden="true"
            className="absolute -inset-y-px -right-px flex w-2 cursor-col-resize items-center justify-center opacity-0 group-hover:opacity-100"
          >
            <span className="pointer-events-none absolute left-px h-3 w-0.5 rounded-full bg-muted-foreground" />
          </span>
        )}
      </BasePopover.Trigger>
      {linkHandle && linkStart && linkRef && (
        <LinkHandle
          actions={linkHandle}
          start={linkStart}
          role={linkRole}
          ref={linkRef}
        />
      )}
      {draftLabel !== undefined && (
        <DraftDates
          ref={labelRef}
          above={draftAbove === true}
          right={draftRight === true}
        >
          {draftLabel}
        </DraftDates>
      )}
      {clusterOverlay !== undefined && (
        <BasePopover.Trigger
          ref={clusterOverlay.widthRef}
          handle={card.handle}
          id={clusterOverlay.triggerId}
          payload={clusterOverlay.payload}
          openOnHover
          delay={250}
          closeDelay={100}
          tabIndex={-1}
          type="button"
          data-timeline-bar-face=""
          data-timeline-cluster=""
          onPointerDown={activateCluster}
          className="absolute top-0 left-0 block w-(--bar-width) cursor-pointer rounded-sm bg-transparent"
        >
          <span className="sr-only">{clusterOverlay.accessibleName}</span>
        </BasePopover.Trigger>
      )}
    </td>
  )
}
