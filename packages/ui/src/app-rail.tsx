import type { IconName } from '@aster/ui/icons'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  useContext,
  useId,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { CountBadge, type CountBadgeProps } from './badge'
import { Brand } from './controls'
import { Glyph } from './glyph'
import {
  currentPage,
  followLink,
  FollowContext,
  type NavTarget,
} from './nav-target'
import { PaneScroll } from './pane-scroll'
import { useClippedText } from './use-clipped-text'
import { TooltipPortal } from './tooltip'

export type RailItem = NavTarget & {
  readonly id: string
  readonly icon: IconName
  readonly text: string
  readonly unread?: {
    readonly count: number
    readonly label: string
    readonly format: CountBadgeProps['format']
  }
}

// Opens something above the page.
export type RailAction = {
  readonly icon: IconName
  readonly text: string
  // Names the keys that do the same, in the hint and for assistive technology.
  readonly keys: { readonly text: string; readonly shortcut: string }
  readonly onPress: (opener: RefObject<HTMLElement | null>) => void
}

export type AppRailProps = {
  readonly label: string
  readonly home: NavTarget & { readonly label: string }
  // Stands above the items.
  readonly action?: RailAction
  readonly items: readonly RailItem[]
  readonly endItems?: readonly RailItem[]
  readonly account: ReactNode
}

const entry =
  'relative flex min-h-12 w-12 shrink-0 flex-col items-center justify-center gap-1 rounded-sm text-micro text-muted-foreground hover:bg-shell-hover data-active:bg-card data-active:text-foreground data-active:shadow-raised motion-safe:transition-colors motion-safe:duration-fast'

type HintLinkProps = {
  readonly item: NavTarget
  readonly children: ReactNode
} & (
  | { readonly afterFollow: (() => void) | null; readonly summary?: never }
  | {
      readonly afterFollow?: never
      readonly summary: {
        readonly handle: ReturnType<typeof Tooltip.createHandle<string>>
        readonly text: string
        readonly focusRef: Ref<HTMLAnchorElement> | undefined
      }
    }
)

// A clipped rail label repeats the link name. A row summary adds details
// that assistive technology also needs before the tooltip opens.
export function HintLink({
  item,
  children,
  afterFollow = null,
  summary,
}: HintLinkProps) {
  const description = useId()
  return (
    <>
      <Tooltip.Trigger
        handle={summary?.handle}
        payload={summary?.text}
        render={
          <a
            ref={summary?.focusRef}
            href={item.href}
            aria-current={currentPage(item.current)}
            aria-describedby={summary ? description : undefined}
            onClick={followLink(item, afterFollow)}
            data-active={
              currentPage(item.current) !== undefined ? '' : undefined
            }
            className={
              summary
                ? 'flex min-w-0 flex-1 items-start gap-2 px-4 py-2 hover:bg-accent focus-visible:-outline-offset-2'
                : entry
            }
          >
            {children}
          </a>
        }
      />
      {summary && (
        <span id={description} className="hidden">
          {summary.text}
        </span>
      )}
    </>
  )
}

function RailLink({ item }: { item: RailItem }) {
  const { room, clipped, probe } = useClippedText(item.text)
  const afterFollow = useContext(FollowContext)
  const { unread } = item
  return (
    <Tooltip.Root disabled={!clipped}>
      <HintLink item={item} afterFollow={afterFollow}>
        <Glyph name={item.icon} size="lg" />
        {probe}
        <span ref={room} className="w-14 truncate text-center">
          {item.text}
        </span>
        {unread && unread.count > 0 && (
          <span className="sr-only">{unread.label}</span>
        )}
        {unread && unread.count > 0 && (
          <span className="absolute -top-1 -right-1 flex">
            <CountBadge
              tone="destructive"
              count={unread.count}
              format={unread.format}
            />
          </span>
        )}
      </HintLink>
      {clipped && <TooltipPortal content={item.text} side="right" />}
    </Tooltip.Root>
  )
}

function RailButton({ action }: { action: RailAction }) {
  const { icon, text, keys, onPress } = action
  function press({ currentTarget }: MouseEvent<HTMLElement>) {
    onPress({ current: currentTarget })
  }
  return (
    <Tooltip.Root>
      <Tooltip.Trigger
        type="button"
        aria-keyshortcuts={keys.shortcut}
        onClick={press}
        className={entry}
      >
        <Glyph name={icon} size="lg" />
        <span className="w-14 truncate text-center">{text}</span>
      </Tooltip.Trigger>
      <TooltipPortal content={keys.text} side="right" />
    </Tooltip.Root>
  )
}

export function AppRail({
  label,
  home,
  action,
  items,
  endItems,
  account,
}: AppRailProps) {
  const afterFollow = useContext(FollowContext)
  return (
    <nav
      aria-label={label}
      data-app-rail=""
      className="flex h-full shrink-0 flex-col items-center gap-2 bg-shell py-3"
    >
      <a
        aria-label={home.label}
        aria-current={currentPage(home.current)}
        href={home.href}
        onClick={followLink(home, afterFollow)}
        className="flex size-9 shrink-0 items-center justify-center rounded-sm hover:bg-shell-hover motion-safe:transition-colors motion-safe:duration-fast"
      >
        <Brand />
      </a>
      <PaneScroll>
        <div className="flex flex-col items-center gap-2 py-2">
          {action && <RailButton action={action} />}
          {items.map((item) => (
            <RailLink key={item.id} item={item} />
          ))}
        </div>
      </PaneScroll>
      {endItems?.map((item) => (
        <RailLink key={item.id} item={item} />
      ))}
      {account}
    </nav>
  )
}
