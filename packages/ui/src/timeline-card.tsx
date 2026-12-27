import type { OptionHue, WorkItemType } from '@aster/tokens'
import { ChevronRight, CircleAlert } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { cva } from 'class-variance-authority'
import {
  createContext,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { StatusDot } from './badge'
import { cn } from './cn'
import { useHoverGuard } from './hover-guard'
import { TypeIcon } from './type-icon'

export type LinkTarget = { readonly row: number; readonly barId: string }

type CardLink = {
  readonly editable?: boolean | undefined
  readonly dependencyId: string
  readonly kind: string
  readonly title: string
  readonly relationText: string
  readonly violatedText?: string | undefined
  readonly target?: LinkTarget | undefined
}

export type FollowLink = (target: LinkTarget, focusVisible: boolean) => void

export function keyboardClick(event: MouseEvent<HTMLButtonElement>) {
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
  // What the fill of the bar stands for, unless it is the node.
  readonly colorFieldLabel?: string | undefined
  readonly colorLabel?: string | undefined
  readonly colorHue?: OptionHue | undefined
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

export function cardTrigger(
  handle: CardTrigger['handle'],
  setPressed: CardTrigger['setPressed'],
  clearOverride: CardTrigger['clearOverride'],
): CardTrigger {
  return { handle, setPressed, clearOverride }
}

export const cardContext = createContext<CardTrigger | null>(null)

export function iconSmSize() {
  return 'sm' as const
}

export function isClusterPayload(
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
        pink: 'bg-option-pink-subtle text-option-pink-text',
        brown: 'bg-option-brown-subtle text-option-brown-text',
      },
    },
  },
)

export function DetailTypeBadge({
  hue,
  children,
}: {
  hue: OptionHue
  children: ReactNode
}) {
  return <span className={detailTypeBadge({ hue })}>{children}</span>
}

export function ClusterItem({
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

export function TimelineLinkRow({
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

export function DetailLinks({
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

export function TimelineCardPopup({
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

export function TimelineDisclosurePopup({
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
