import { ChevronRight } from '@aster/ui/icons'
import { Button } from '@base-ui/react/button'
import { Tooltip } from '@base-ui/react/tooltip'
import {
  Children,
  createContext,
  useContext,
  useState,
  type ReactNode,
} from 'react'
import {
  currentPage,
  followLink,
  FollowContext,
  type NavTarget,
} from './nav-target'
import { Button as ActionButton } from './controls'
import { PaneScroll } from './pane-scroll'
import { useClippedText } from './use-clipped-text'
import { TooltipPortal } from './tooltip'

export type SidebarProps = {
  readonly label: string
  readonly head: ReactNode
  readonly children: ReactNode
}
export type SidebarSectionProps = {
  readonly title: string
  readonly action?: ReactNode
  readonly emptyText?: string
  // Such as another attempt to load the section.
  readonly emptyAction?:
    { readonly label: string; readonly onClick: () => void } | undefined
  readonly children?: ReactNode
} & (
  | { readonly open?: never; readonly onOpenChange?: never }
  | { readonly open: boolean; readonly onOpenChange: (open: boolean) => void }
)
export type SidebarItemProps = NavTarget & {
  readonly text: string
  readonly mark?: ReactNode
  readonly count?:
    { readonly value: string; readonly label: string } | undefined
  readonly menu?: ReactNode
}

const Folded = createContext(false)

export function Sidebar({ label, head, children }: SidebarProps) {
  return (
    <nav aria-label={label} className="flex h-full min-h-0 flex-col bg-sidebar">
      <div data-pane-head="" className="shrink-0 border-b p-2">
        {head}
      </div>
      <PaneScroll>
        <div className="flex flex-col gap-3 px-2 py-1">{children}</div>
      </PaneScroll>
    </nav>
  )
}

// Links that need no title, close together.
export function SidebarGroup({ children }: { children: ReactNode }) {
  return <div className="shrink-0">{children}</div>
}

export function SidebarSection({
  title,
  open,
  onOpenChange,
  action,
  emptyText,
  emptyAction,
  children,
}: SidebarSectionProps) {
  function toggle() {
    if (open !== undefined) onOpenChange(!open)
  }
  return (
    <section className="shrink-0">
      <div
        data-section-head=""
        className="flex h-control-sm items-center justify-between gap-1 text-caption text-muted-foreground"
      >
        {open === undefined ? (
          <span className="truncate px-2">{title}</span>
        ) : (
          <Button
            aria-expanded={open}
            onClick={toggle}
            className="flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1 rounded-sm px-2 hover:text-foreground motion-safe:transition-colors motion-safe:duration-fast"
          >
            <span className={open ? 'rotate-90' : ''}>
              <ChevronRight size="xs" />
            </span>
            <span className="truncate">{title}</span>
          </Button>
        )}
        {action != null && action !== false && (
          <div
            data-section-action=""
            className="shrink-0 motion-safe:transition-opacity motion-safe:duration-fast"
          >
            {action}
          </div>
        )}
      </div>
      <Folded.Provider value={open === false}>
        {Children.toArray(children).length > 0
          ? children
          : open !== false &&
            emptyText !== undefined && (
              <>
                <p className="px-2 py-1 text-muted-foreground">{emptyText}</p>
                {emptyAction && (
                  <div className="px-2 py-1">
                    <ActionButton size="sm" onClick={emptyAction.onClick}>
                      {emptyAction.label}
                    </ActionButton>
                  </div>
                )}
              </>
            )}
      </Folded.Provider>
    </section>
  )
}

export function SidebarItem(item: SidebarItemProps) {
  const folded = useContext(Folded)
  const { room, clipped, probe } = useClippedText(item.text)
  const afterFollow = useContext(FollowContext)
  const current = currentPage(item.current) !== undefined
  const [initialCurrent, setInitialCurrent] = useState(current)
  function revealCurrent(link: HTMLAnchorElement | null) {
    link?.scrollIntoView({ block: 'nearest', behavior: 'instant' })
    if (link) setInitialCurrent(false)
  }
  if (folded && !current) return null
  const { text, mark, count, menu } = item
  return (
    <div
      data-sidebar-item=""
      data-current={current ? '' : undefined}
      className="relative flex h-control-md items-center rounded-sm hover:bg-accent data-current:bg-selected data-current:text-selected-foreground motion-safe:transition-colors motion-safe:duration-fast"
    >
      <Tooltip.Root disabled={!clipped}>
        <Tooltip.Trigger
          render={
            <a
              ref={initialCurrent ? revealCurrent : undefined}
              href={item.href}
              onClick={followLink(item, afterFollow)}
              aria-current={currentPage(item.current)}
              className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-sm px-2"
            >
              <span className="flex w-4 shrink-0 items-center justify-center">
                {mark}
              </span>
              <span
                className={
                  current ? 'min-w-0 flex-1 font-medium' : 'min-w-0 flex-1'
                }
              >
                {probe}
                <span ref={room} className="block truncate">
                  {text}
                </span>
              </span>
              {count && <span className="sr-only">{count.label}</span>}
              {(count !== undefined || (menu != null && menu !== false)) && (
                <span
                  data-sidebar-count=""
                  className="w-8 shrink-0 text-end text-caption text-muted-foreground tabular-nums"
                >
                  {count && <span aria-hidden="true">{count.value}</span>}
                </span>
              )}
            </a>
          }
        />
        {clipped && <TooltipPortal content={text} side="right" />}
      </Tooltip.Root>
      {menu != null && menu !== false && (
        <div
          data-sidebar-menu=""
          className="absolute right-1 flex motion-safe:transition-opacity motion-safe:duration-fast"
        >
          {menu}
        </div>
      )}
    </div>
  )
}
