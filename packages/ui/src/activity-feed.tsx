import type { OptionHue } from '@aster/tokens'
import {
  ArrowRight,
  Bot,
  ChevronRight,
  Trash,
  Zap,
  type IconName,
} from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import {
  createContext,
  Fragment,
  memo,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import type { AgentRunAction } from './agent-run-panel'
import { AgentAvatar, Avatar } from './avatar'
import { Glyph } from './glyph'
import { DeliveryProblem, type Delivery } from './delivery'
import { CardAction, type CardActionProps } from './node-card'
import { usePaneScroll } from './pane-scroll'
import { usePanelFocus } from './panel-focus'
import { createReadingPosition, type ReadingPosition } from './reading-position'
import { Spinner } from './spinner'
import { Tag } from './tag'
import { TooltipPortal } from './tooltip'
import { useClippedText } from './use-clipped-text'

export type ActivityActor = {
  readonly name: string
} & (
  | {
      readonly kind: 'member'
      readonly memberId: string
      readonly src?: string | undefined
    }
  // Nobody is left of a comment that was deleted. Its name says so.
  | { readonly kind: 'agent' | 'automation' | 'nobody' }
)

export type ActivityTime = {
  readonly text: string
  readonly full: string
}

export type ActivityValue = {
  readonly text: string
  readonly hue?: OptionHue | undefined
}

export type ActivityChange = {
  readonly kind: 'change'
  readonly id: string
  readonly icon: IconName
  readonly actor: ActivityActor
  readonly text: string
  readonly value?:
    | {
        readonly from?: ActivityValue | undefined
        readonly to: ActivityValue
      }
    | undefined
  readonly time: ActivityTime
}

export type ActivityGroup = {
  readonly kind: 'group'
  readonly id: string
  readonly actor: ActivityActor
  readonly text: string
  readonly time: ActivityTime
  readonly changes: readonly ActivityChange[]
}

export type ActivityComment = {
  readonly kind: 'comment'
  readonly id: string
  readonly actor: ActivityActor
  readonly time: ActivityTime
  readonly edited?: string | undefined
  readonly body: ReactNode
  readonly menu?: ReactNode
  // `FileList`, when files go with the text.
  readonly files?: ReactNode
  // `ReactionList`, once somebody chose one.
  readonly reactions?: ReactNode
  // `CommentThread`, once somebody answers.
  readonly thread?: ReactNode
  readonly delivery?: Delivery | undefined
}

export type ActivityEntry = ActivityChange | ActivityGroup | ActivityComment

export type ActivityFeedProps = {
  readonly label: string
  readonly entries: readonly ActivityEntry[]
  readonly earlier?: AgentRunAction | undefined
  readonly unread?: { readonly from: string; readonly text: string } | undefined
  readonly reveal?:
    { readonly id: string; readonly marked: boolean } | undefined
  readonly latestText: (count: number) => string
  readonly toText: string
  readonly emptyText: string
}

// What the parts of one feed share.
export const FeedParts = createContext<
  | { readonly reader: ReadingPosition; readonly hints: TooltipHandle }
  | undefined
>(undefined)

type TooltipHandle = ReturnType<typeof BaseTooltip.createHandle<string>>

function createHints() {
  return BaseTooltip.createHandle<string>()
}

function renderHint({ payload }: { payload: string | undefined }) {
  return payload === undefined ? null : <TooltipPortal content={payload} />
}

function ActivityTimestamp({
  time,
  hints,
}: {
  time: ActivityTime
  hints: TooltipHandle
}) {
  return (
    <BaseTooltip.Trigger
      handle={hints}
      payload={time.full}
      render={<span />}
      className="shrink-0 text-caption whitespace-nowrap text-muted-foreground"
    >
      <span aria-hidden="true">{time.text}</span>
      <span className="sr-only">{time.full}</span>
    </BaseTooltip.Trigger>
  )
}

function ActivityTagValue({ text, hue }: { text: string; hue: OptionHue }) {
  const { room, clipped, probe } = useClippedText(text)
  return (
    <span ref={room} className="relative inline-flex max-w-50 min-w-0">
      {probe}
      <Tag hue={hue} truncated={clipped}>
        {text}
      </Tag>
    </span>
  )
}

function ActivityPlainValue({
  text,
  hints,
}: {
  text: string
  hints: TooltipHandle
}) {
  const { room, clipped, probe } = useClippedText(text)
  return (
    <span
      ref={room}
      className="relative inline-flex max-w-50 min-w-0 items-center text-foreground"
    >
      {probe}
      {clipped ? (
        <BaseTooltip.Trigger
          handle={hints}
          payload={text}
          render={<span />}
          tabIndex={0}
          className="inline-flex min-h-6 max-w-full min-w-0 items-center rounded-xs"
        >
          <span className="min-w-0 truncate">{text}</span>
        </BaseTooltip.Trigger>
      ) : (
        <span className="min-w-0 truncate">{text}</span>
      )}
    </span>
  )
}

function ActivityValueChip({
  value,
  hints,
}: {
  value: ActivityValue
  hints: TooltipHandle
}) {
  if (value.hue !== undefined)
    return <ActivityTagValue text={value.text} hue={value.hue} />
  return <ActivityPlainValue text={value.text} hints={hints} />
}

function ChangeLine({
  change,
  toText,
  hints,
  showActor = true,
}: {
  change: ActivityChange
  toText: string
  hints: TooltipHandle
  showActor?: boolean
}) {
  const { actor, text, value, time } = change
  return (
    <div className="flex min-h-control-sm min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-caption">
      {showActor && (
        <span className="min-w-0 font-medium wrap-anywhere text-foreground">
          {actor.name}
        </span>
      )}
      {value === undefined ? (
        <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
          <span className="min-w-0 wrap-anywhere text-muted-foreground">
            {text}
          </span>
          <ActivityTimestamp time={time} hints={hints} />
        </span>
      ) : (
        <>
          <span className="min-w-0 wrap-anywhere text-muted-foreground">
            {text}
          </span>
          {value.from !== undefined && (
            <span className="inline-flex max-w-full min-w-0 items-center gap-1">
              <ActivityValueChip value={value.from} hints={hints} />
              <span
                aria-hidden="true"
                className="inline-flex shrink-0 text-muted-foreground"
              >
                <ArrowRight size="xs" />
              </span>
              <span className="sr-only">{toText}</span>
            </span>
          )}
          <span className="inline-flex max-w-full min-w-0 items-center gap-1.5">
            <ActivityValueChip value={value.to} hints={hints} />
            <ActivityTimestamp time={time} hints={hints} />
          </span>
        </>
      )}
    </div>
  )
}

export function CommentMark({
  actor,
  size = 'md',
}: {
  actor: ActivityActor
  size?: 'sm' | 'md'
}) {
  if (actor.kind === 'member')
    return (
      <Avatar
        decorative
        memberId={actor.memberId}
        name={actor.name}
        src={actor.src}
        size={size}
      />
    )
  if (actor.kind === 'agent')
    return <AgentAvatar decorative name={actor.name} size={size} />
  return (
    <span
      className={
        size === 'sm'
          ? 'inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-foreground select-none'
          : 'inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-foreground select-none'
      }
    >
      {actor.kind === 'nobody' ? <Trash size="sm" /> : <Zap size="sm" />}
    </span>
  )
}

function ChangeMark({ actor, icon }: { actor: ActivityActor; icon: IconName }) {
  return (
    <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
      {actor.kind === 'agent' ? (
        <Bot />
      ) : actor.kind === 'automation' ? (
        <Zap />
      ) : (
        <Glyph name={icon} />
      )}
    </span>
  )
}

function groupIcon(changes: readonly ActivityChange[]): IconName {
  const first = changes[0]?.icon
  if (first !== undefined && changes.every((change) => change.icon === first))
    return first
  return 'Pencil'
}

// Who said what and when, in the frame of a comment or below another one.
export function CommentContent({
  entry: {
    actor,
    time,
    edited,
    body,
    menu,
    files,
    reactions,
    thread,
    delivery,
  },
  authorId,
  hints,
  inset,
}: {
  entry: ActivityComment
  authorId: string
  hints: TooltipHandle
  // Keeps its content away from the frame around it.
  inset: boolean
}) {
  const sending = delivery?.state === 'sending'
  const nobody = actor.kind === 'nobody'
  return (
    <>
      <div
        className={
          inset
            ? 'flex h-9 min-w-0 items-center gap-2 px-3'
            : 'flex h-control-sm min-w-0 items-center gap-2'
        }
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <span
            id={authorId}
            className={
              nobody
                ? 'min-w-0 truncate text-body text-muted-foreground'
                : 'min-w-0 truncate text-body font-medium text-foreground'
            }
          >
            {actor.name}
          </span>
          {sending ? (
            <span className="flex shrink-0 items-center gap-1.5 text-caption whitespace-nowrap text-muted-foreground">
              <Spinner size="sm" label={delivery.text} />
              <span aria-hidden="true">{delivery.text}</span>
            </span>
          ) : (
            <>
              <ActivityTimestamp time={time} hints={hints} />
              {edited !== undefined && (
                <span className="shrink-0 text-caption whitespace-nowrap text-muted-foreground">
                  {edited}
                </span>
              )}
            </>
          )}
        </div>
        {!sending && menu != null && menu !== false && (
          <div
            data-activity-menu=""
            className="flex shrink-0 items-center motion-safe:transition-opacity motion-safe:duration-fast"
          >
            {menu}
          </div>
        )}
      </div>
      {!nobody && (
        <div
          data-activity-body=""
          className={
            inset
              ? 'min-w-0 px-3 pb-3 text-body-lg wrap-anywhere'
              : 'min-w-0 pb-1 text-body wrap-anywhere'
          }
        >
          {body}
        </div>
      )}
      {files != null && files !== false && (
        <div className={inset ? 'px-3 pb-3' : 'pb-1'}>{files}</div>
      )}
      {delivery?.state === 'failed' && (
        <div className={inset ? 'px-3 pb-2' : 'pb-1'}>
          <DeliveryProblem delivery={delivery} />
        </div>
      )}
      {reactions != null && reactions !== false && (
        <div className={inset ? 'px-3 pb-3' : 'pb-1'}>{reactions}</div>
      )}
      {thread}
    </>
  )
}

function ActivityCommentRow({
  entry,
  marked,
  hints,
}: {
  entry: ActivityComment
  marked: boolean
  hints: TooltipHandle
}) {
  const authorId = useId()
  return (
    <article
      aria-labelledby={authorId}
      data-activity-comment=""
      className={
        marked
          ? 'min-w-0 rounded-md border border-primary bg-card text-card-foreground'
          : 'min-w-0 rounded-md border border-border-subtle bg-card text-card-foreground'
      }
    >
      <CommentContent entry={entry} authorId={authorId} hints={hints} inset />
    </article>
  )
}

function ActivityGroupRow({
  entry,
  toText,
  reader,
  hints,
}: {
  entry: ActivityGroup
  toText: string
  reader: ReadingPosition
  hints: TooltipHandle
}) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  function toggle(event: MouseEvent<HTMLButtonElement>) {
    event.currentTarget.focus({ preventScroll: true })
    reader.holdControl(event.currentTarget)
    setOpen(!open)
  }
  return (
    <div className="min-w-0">
      <div className="flex min-h-control-sm min-w-0 flex-wrap items-center gap-y-0.5 text-caption">
        <BaseButton
          type="button"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          onClick={toggle}
          className="inline-flex min-h-control-sm max-w-full cursor-pointer flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-sm pr-1.5 text-left text-caption hover:bg-accent motion-safe:transition-colors motion-safe:duration-fast"
        >
          <span className="min-w-0 font-medium wrap-anywhere text-foreground">
            {entry.actor.name}
          </span>
          <span className="inline-flex max-w-full min-w-0 items-center gap-1 text-muted-foreground">
            <span className="min-w-0 wrap-anywhere">{entry.text}</span>
            <span
              aria-hidden="true"
              className={
                open
                  ? 'inline-flex shrink-0 rotate-90 text-faint-foreground motion-safe:transition-transform motion-safe:duration-base motion-safe:ease-enter'
                  : 'inline-flex shrink-0 text-faint-foreground motion-safe:transition-transform motion-safe:duration-base motion-safe:ease-enter'
              }
            >
              <ChevronRight size="sm" />
            </span>
          </span>
        </BaseButton>
        <ActivityTimestamp time={entry.time} hints={hints} />
      </div>
      {open && (
        <ol
          id={listId}
          data-activity-group-list=""
          className="mt-1 flex min-w-0 flex-col gap-1"
        >
          {entry.changes.map((change) => (
            <Fragment key={change.id}>
              <li className="min-w-0">
                <ChangeLine
                  change={change}
                  toText={toText}
                  hints={hints}
                  showActor={change.actor.name !== entry.actor.name}
                />
              </li>
            </Fragment>
          ))}
        </ol>
      )}
    </div>
  )
}

type ActivityRowProps = {
  readonly entry: ActivityEntry
  readonly reader: ReadingPosition
  readonly hints: TooltipHandle
  readonly toText: string
  readonly unreadText: string | undefined
  readonly beforeUnread: boolean
  readonly marked: boolean
}

function sameRow(a: ActivityRowProps, b: ActivityRowProps) {
  return (
    a.entry === b.entry &&
    a.reader === b.reader &&
    a.hints === b.hints &&
    a.toText === b.toText &&
    a.unreadText === b.unreadText &&
    a.beforeUnread === b.beforeUnread &&
    a.marked === b.marked
  )
}

const ActivityRow = memo(function ActivityRow({
  entry,
  reader,
  hints,
  toText,
  unreadText,
  beforeUnread,
  marked,
}: ActivityRowProps) {
  const row = useRef<HTMLDivElement>(null)
  const { id, kind } = entry
  useLayoutEffect(() => {
    const node = row.current
    if (node) return reader.track(id, node)
  }, [reader, id])
  const comment = kind === 'comment'
  return (
    <li
      data-activity-item={comment ? 'comment' : 'change'}
      data-activity-has-unread={unreadText !== undefined ? '' : undefined}
      data-activity-before-unread={beforeUnread ? '' : undefined}
      className="relative min-w-0"
    >
      {unreadText !== undefined && (
        <div
          data-activity-unread=""
          className="flex items-center gap-2 pb-3 text-caption font-medium text-selected-foreground"
        >
          <span
            aria-hidden="true"
            className="h-px flex-1 bg-selected-foreground"
          />
          <span className="shrink-0">{unreadText}</span>
        </div>
      )}
      <div ref={row} className="flex min-w-0 items-stretch gap-3">
        <div
          aria-hidden="true"
          data-activity-mark=""
          className="relative flex w-6 shrink-0 flex-col items-center"
        >
          <span data-activity-rail-top="" />
          <div className="mt-1.5 flex shrink-0 items-center justify-center">
            {comment ? (
              <CommentMark actor={entry.actor} />
            ) : (
              <ChangeMark
                actor={entry.actor}
                icon={
                  entry.kind === 'group' ? groupIcon(entry.changes) : entry.icon
                }
              />
            )}
          </div>
          <span data-activity-rail-bottom="" />
        </div>
        <div className="min-w-0 flex-1">
          {entry.kind === 'comment' ? (
            <ActivityCommentRow entry={entry} marked={marked} hints={hints} />
          ) : entry.kind === 'group' ? (
            <ActivityGroupRow
              entry={entry}
              toText={toText}
              reader={reader}
              hints={hints}
            />
          ) : (
            <ChangeLine change={entry} toText={toText} hints={hints} />
          )}
        </div>
      </div>
    </li>
  )
}, sameRow)

function createFeedReader() {
  return createReadingPosition({ startAtEnd: false })
}

export function ActivityFeed({
  label,
  entries,
  earlier,
  unread,
  reveal,
  latestText,
  toText,
  emptyText,
}: ActivityFeedProps) {
  const pane = usePaneScroll()
  const [reader] = useState(createFeedReader)
  const [hints] = useState(createHints)
  const [parts] = useState({ reader, hints })
  const [unseenCount, setUnseenCount] = useState(0)
  const feed = useRef<HTMLDivElement>(null)
  const { target, enter, leave } = usePanelFocus<HTMLOListElement>(true)
  const hasEarlier = earlier !== undefined

  useLayoutEffect(() => {
    if (!pane || !feed.current) return
    const root = feed.current
    return pane.subscribe(() => {
      setUnseenCount(
        reader.scroll(pane.viewport, pane.content, root).unseenCount,
      )
    })
  }, [pane, reader])

  useLayoutEffect(() => {
    if (!pane || !feed.current) return
    return reader.observe(
      pane.viewport,
      pane.content,
      entries.map((entry) => entry.id),
      (next) => {
        setUnseenCount(next.unseenCount)
      },
      reveal,
      feed.current,
    )
  }, [pane, reader, entries, hasEarlier, reveal])

  function latestAction(): CardActionProps {
    return {
      label: latestText(unseenCount),
      onSelect() {
        if (!pane || !feed.current) return
        target.current?.focus({ preventScroll: true })
        setUnseenCount(
          reader.jumpToFirstUnseen(pane.viewport, pane.content, feed.current)
            .unseenCount,
        )
      },
    }
  }

  return (
    <div
      ref={feed}
      data-activity-feed=""
      onFocusCapture={enter}
      onBlurCapture={leave}
      className="relative min-w-0"
    >
      {earlier !== undefined && (
        <div className="mb-3 pl-9">
          <CardAction variant="secondary" action={earlier} />
        </div>
      )}
      <FeedParts value={parts}>
        <ol
          ref={target}
          tabIndex={-1}
          aria-label={label}
          className="flex min-w-0 flex-col"
        >
          {entries.map((entry, index) => (
            <ActivityRow
              key={entry.id}
              entry={entry}
              reader={reader}
              hints={hints}
              toText={toText}
              unreadText={unread?.from === entry.id ? unread.text : undefined}
              beforeUnread={
                unread !== undefined &&
                entries.at(index + 1)?.id === unread.from
              }
              marked={reveal?.id === entry.id && reveal.marked}
            />
          ))}
        </ol>
      </FeedParts>
      <BaseTooltip.Root handle={hints}>{renderHint}</BaseTooltip.Root>
      {entries.length === 0 && (
        <p className="py-6 text-center text-body wrap-anywhere text-muted-foreground">
          {emptyText}
        </p>
      )}
      {pane !== null && (
        <div className="pointer-events-none sticky bottom-2 z-sticky flex h-0 w-full flex-col items-end justify-end">
          <output className="pointer-events-auto">
            {unseenCount > 0 && (
              <span className="inline-flex rounded-sm shadow-overlay">
                <CardAction variant="outline" action={latestAction()} />
              </span>
            )}
          </output>
        </div>
      )}
    </div>
  )
}
