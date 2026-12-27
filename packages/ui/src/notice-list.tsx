import { useId, useState, type ReactNode, type Ref } from 'react'
import { IconButton } from './icon-button'
import { followLink, type NavTarget } from './nav-target'

export type NoticeGroupProps = {
  readonly title: string
  readonly children: ReactNode
}
export type NoticeProps = {
  // Without it, the row leads nowhere.
  readonly to?: NavTarget | undefined
  // The link, for the focus to come back to.
  readonly focusRef?: Ref<HTMLAnchorElement> | undefined
  // Who or what it comes from.
  readonly mark: ReactNode
  readonly title: string
  // The rest of the message.
  readonly details?: string | undefined
  // Where it happened.
  readonly origin?: string | undefined
  readonly time: { readonly text: string; readonly full: string }
  // Nobody has read it yet.
  readonly unread: boolean
  readonly labels: { readonly unread: string; readonly read: string }
  readonly onRead: () => void
}

// Messages to a person, in groups below each other.
export function NoticeList({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-240 min-w-0 flex-col items-stretch gap-6 p-4">
      {children}
    </div>
  )
}

// What stands above such a list and stays while the list changes.
export function ListTools({ children }: { children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-240 min-w-0 shrink-0 flex-wrap items-center gap-2 px-4 pt-4">
      {children}
    </div>
  )
}

// The messages of a day, the newest first.
export function NoticeGroup({ title, children }: NoticeGroupProps) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2
        id={id}
        className="px-1 text-caption wrap-anywhere text-muted-foreground tabular-nums"
      >
        {title}
      </h2>
      <ul className="flex flex-col gap-px overflow-hidden rounded-md border border-border bg-border text-card-foreground">
        {children}
      </ul>
    </section>
  )
}

export function ListRow({ children }: { children: ReactNode }) {
  return <li className="flex items-stretch bg-card">{children}</li>
}

export function Notice({
  to,
  focusRef,
  mark,
  title,
  details,
  origin,
  time,
  unread,
  labels,
  onRead,
}: NoticeProps) {
  // The button that somebody pressed stays, so the focus is not lost.
  const [pressed, setPressed] = useState(false)
  const content = (
    <>
      <span className="flex h-6 w-2 shrink-0 items-center">
        {unread && (
          <span className="size-2 rounded-full bg-primary">
            <span className="sr-only">{labels.unread}</span>
          </span>
        )}
      </span>
      <span className="flex size-6 shrink-0 items-center justify-center text-muted-foreground">
        {mark}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5 pt-0.5">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span
            className={
              unread
                ? 'min-w-0 grow basis-48 text-body font-medium wrap-anywhere'
                : 'min-w-0 grow basis-48 text-body wrap-anywhere'
            }
          >
            {title}
          </span>
          <span className="text-caption text-muted-foreground tabular-nums">
            <span aria-hidden="true">{time.text}</span>
            <span className="sr-only">{time.full}</span>
          </span>
        </span>
        {details !== undefined && (
          <span className="line-clamp-2 text-body wrap-anywhere text-muted-foreground">
            {details}
          </span>
        )}
        {origin !== undefined && (
          <span className="text-caption wrap-anywhere text-muted-foreground">
            {origin}
          </span>
        )}
      </span>
    </>
  )
  return (
    <ListRow>
      {to ? (
        <a
          ref={focusRef}
          href={to.href}
          onClick={followLink(to, null)}
          className="flex min-w-0 flex-1 items-start gap-3 py-3 pr-2 pl-4 hover:bg-accent focus-visible:-outline-offset-2 motion-safe:transition-colors motion-safe:duration-fast"
        >
          {content}
        </a>
      ) : (
        <div className="flex min-w-0 flex-1 items-start gap-3 py-3 pr-2 pl-4">
          {content}
        </div>
      )}
      <span className="flex w-10 shrink-0 items-start justify-center pt-3">
        {(unread || pressed) && (
          <IconButton
            keepsFocus
            icon="Check"
            size="xs"
            label={labels.read}
            disabled={!unread}
            onClick={() => {
              setPressed(true)
              onRead()
            }}
          />
        )}
      </span>
    </ListRow>
  )
}
