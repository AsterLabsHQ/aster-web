import { ChevronRight, type IconName } from '@aster/ui/icons'
import { Button as BaseButton } from '@base-ui/react/button'
import { Popover as BasePopover } from '@base-ui/react/popover'
import { Toolbar } from '@base-ui/react/toolbar'
import { Tooltip as BaseTooltip } from '@base-ui/react/tooltip'
import { cva } from 'class-variance-authority'
import {
  Fragment,
  useContext,
  useId,
  useState,
  type MouseEvent,
  type ReactNode,
} from 'react'
import {
  CommentContent,
  CommentMark,
  FeedParts,
  type ActivityComment,
} from './activity-feed'
import type { AgentRunAction } from './agent-run-panel'
import { ActionTrigger } from './controls'
import { Glyph } from './glyph'
import { ToolbarIcon } from './icon-button'
import { CardAction } from './node-card'
import { PopoverContent } from './popover'
import { TooltipPortal } from './tooltip'

type Choice = {
  readonly id: string
  readonly icon: IconName
  readonly label: string
  readonly pressed: boolean
}
export type CommentReaction = Choice & {
  readonly count: string
  // Who chose it.
  readonly people: string
}

// All reactions in one row, as a toolbar. A second press on one takes it back.
export function ReactionPicker({
  label,
  choices,
  onReact,
}: {
  readonly label: string
  readonly choices: readonly Choice[]
  readonly onReact: (id: string, on: boolean) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <BasePopover.Root open={open} onOpenChange={setOpen}>
      <ActionTrigger
        Trigger={BasePopover.Trigger}
        trigger={{ iconOnly: true, icon: 'SmilePlus', label }}
      />
      <PopoverContent size="bar" align="end" title={label} titleHidden>
        <Toolbar.Root aria-label={label} className="flex items-center">
          {choices.map(({ id, icon, label: name, pressed }) => (
            <ToolbarIcon
              key={id}
              icon={icon}
              label={name}
              pressed={pressed}
              disabled={false}
              onClear={() => {
                onReact(id, !pressed)
                setOpen(false)
              }}
            />
          ))}
        </Toolbar.Root>
      </PopoverContent>
    </BasePopover.Root>
  )
}

const chip = cva(
  'inline-flex h-control-xs shrink-0 items-center gap-1 rounded-sm border px-2 text-caption tabular-nums motion-safe:transition-colors motion-safe:duration-fast',
  {
    variants: {
      pressed: {
        true: 'border-selected-foreground bg-selected text-selected-foreground',
        false: 'border-border-subtle text-muted-foreground',
      },
      active: { true: 'cursor-pointer', false: 'cursor-default' },
    },
    compoundVariants: [
      { pressed: true, active: true, class: 'hover:bg-selected-hover' },
      { pressed: false, active: true, class: 'hover:bg-accent' },
    ],
  },
)

export function ReactionList({
  label,
  reactions,
  onReact,
}: {
  readonly label: string
  readonly reactions: readonly CommentReaction[]
  // Without it, nobody may react here.
  readonly onReact?: ((id: string, on: boolean) => void) | undefined
}) {
  const active = onReact !== undefined
  return (
    <Toolbar.Root aria-label={label} className="flex flex-wrap gap-1">
      {reactions.map(({ id, icon, label: name, count, people, pressed }) => (
        <BaseTooltip.Root key={id}>
          <BaseTooltip.Trigger
            closeOnClick={false}
            render={
              <Toolbar.Button
                aria-pressed={pressed}
                aria-disabled={!active}
                onClick={() => onReact?.(id, !pressed)}
                className={chip({ pressed, active })}
              >
                <Glyph name={icon} size="sm" />
                <span className="sr-only">{name} </span>
                <span>{count}</span>
              </Toolbar.Button>
            }
          />
          <TooltipPortal content={people} />
        </BaseTooltip.Root>
      ))}
    </Toolbar.Root>
  )
}

function Reply({ entry }: { entry: ActivityComment }) {
  const authorId = useId()
  const parts = useContext(FeedParts)
  if (!parts) throw new Error('COMMENT_THREAD')
  return (
    <div className="flex min-w-0 items-stretch gap-2">
      <span
        aria-hidden="true"
        className="flex h-control-sm shrink-0 items-center"
      >
        <CommentMark actor={entry.actor} size="sm" />
      </span>
      <article
        aria-labelledby={authorId}
        data-activity-comment=""
        className="min-w-0 flex-1"
      >
        <CommentContent
          entry={entry}
          authorId={authorId}
          hints={parts.hints}
          inset={false}
        />
      </article>
    </div>
  )
}

// The replies that the caller has.
export function ReplyList({
  label,
  replies,
  note,
  more,
}: {
  readonly label: string
  readonly replies: readonly ActivityComment[]
  // Says why there are no replies at the moment.
  readonly note?: string | undefined
  readonly more?: AgentRunAction | undefined
}) {
  return (
    <>
      {replies.length > 0 && (
        <ol aria-label={label} className="flex min-w-0 flex-col gap-2">
          {replies.map((entry) => (
            <Fragment key={entry.id}>
              <li className="min-w-0">
                <Reply entry={entry} />
              </li>
            </Fragment>
          ))}
        </ol>
      )}
      {note !== undefined && (
        <p className="text-caption text-muted-foreground">{note}</p>
      )}
      {more !== undefined && (
        <div>
          <CardAction variant="ghost" action={more} />
        </div>
      )}
    </>
  )
}

// What answers a comment, at the end of its frame.
export function CommentThread({
  label,
  open,
  onOpenChange,
  children,
}: {
  // Says how many replies there are. Without it, there are none yet.
  readonly label?: string | undefined
  readonly open: boolean
  readonly onOpenChange: (open: boolean) => void
  // `ReplyList` and the composer for another one. It mounts when the thread opens.
  readonly children: ReactNode
}) {
  const contentId = useId()
  const parts = useContext(FeedParts)
  function toggle(event: MouseEvent<HTMLButtonElement>) {
    event.currentTarget.focus({ preventScroll: true })
    parts?.reader.holdControl(event.currentTarget)
    onOpenChange(!open)
  }
  return (
    <div className="min-w-0 border-t border-border-subtle px-3 py-2">
      {label !== undefined && (
        <BaseButton
          type="button"
          aria-expanded={open}
          aria-controls={open ? contentId : undefined}
          onClick={toggle}
          className="inline-flex min-h-control-sm max-w-full cursor-pointer items-center gap-1 rounded-sm pr-1.5 text-left text-caption font-medium text-muted-foreground hover:bg-accent hover:text-foreground motion-safe:transition-colors motion-safe:duration-fast"
        >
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
          {label}
        </BaseButton>
      )}
      {(open || label === undefined) && (
        <div id={contentId} className="flex min-w-0 flex-col gap-2 pt-1">
          {children}
        </div>
      )}
    </div>
  )
}
